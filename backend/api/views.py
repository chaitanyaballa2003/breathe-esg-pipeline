import io
import csv
import json
from decimal import Decimal
from datetime import datetime
from django.utils import timezone
from django.contrib.auth.models import User
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser

from .models import Organization, DataSource, ActivityData, AuditLog
from .serializers import (
    OrganizationSerializer, DataSourceSerializer, 
    ActivityDataSerializer, AuditLogSerializer
)
from .services.normalization import (
    normalize_sap_record, normalize_utility_record, normalize_travel_record
)
from .services.validation import evaluate_record_status

def get_or_create_mock_analyst():
    """Helper to ensure we always have an analyst user for auditing & approvals"""
    user, created = User.objects.get_or_create(
        username='analyst',
        email='analyst@breatheesg.com'
    )
    if created:
        user.set_password('breatheesg2026')
        user.first_name = 'ESG'
        user.last_name = 'Analyst'
        user.save()
    return user

class OrganizationViewSet(viewsets.ModelViewSet):
    queryset = Organization.objects.all()
    serializer_class = OrganizationSerializer

class DataSourceViewSet(viewsets.ModelViewSet):
    queryset = DataSource.objects.all()
    serializer_class = DataSourceSerializer

    def get_queryset(self):
        org_id = self.request.query_params.get('organization')
        if org_id:
            return self.queryset.filter(organization_id=org_id)
        return self.queryset

class ActivityDataViewSet(viewsets.ModelViewSet):
    queryset = ActivityData.objects.all().order_by('-created_at')
    serializer_class = ActivityDataSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get_queryset(self):
        queryset = self.queryset
        org_id = self.request.query_params.get('organization')
        status_param = self.request.query_params.get('status')
        scope_param = self.request.query_params.get('scope')
        source_param = self.request.query_params.get('source_type')

        if org_id:
            queryset = queryset.filter(organization_id=org_id)
        if status_param:
            queryset = queryset.filter(status=status_param)
        if scope_param:
            queryset = queryset.filter(scope=scope_param)
        if source_param:
            queryset = queryset.filter(data_source__source_type=source_param)
            
        return queryset

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        """Approves a record and locks it from further changes"""
        record = self.get_object()
        if record.is_locked:
            return Response(
                {"detail": "Record is already approved and locked for auditing."},
                status=status.HTTP_400_BAD_REQUEST
            )
            
        if record.status == 'FAILED':
            return Response(
                {"detail": "Cannot approve a record in FAILED status. Fix validation issues first."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Audit logging
        analyst = request.user if request.user.is_authenticated else get_or_create_mock_analyst()
        old_status = record.status
        
        record.status = 'APPROVED'
        record.is_locked = True
        record.approved_by = analyst
        record.approved_at = timezone.now()
        record.save()
        
        AuditLog.objects.create(
            activity_data=record,
            user=analyst,
            action='APPROVE',
            old_values={'status': old_status, 'is_locked': False},
            new_values={'status': 'APPROVED', 'is_locked': True}
        )
        
        return Response(ActivityDataSerializer(record).data)

    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        """Rejects a record"""
        record = self.get_object()
        if record.is_locked:
            return Response(
                {"detail": "Record is locked and cannot be updated."},
                status=status.HTTP_400_BAD_REQUEST
            )
            
        analyst = request.user if request.user.is_authenticated else get_or_create_mock_analyst()
        old_status = record.status
        
        record.status = 'REJECTED'
        record.save()
        
        AuditLog.objects.create(
            activity_data=record,
            user=analyst,
            action='REJECT',
            old_values={'status': old_status},
            new_values={'status': 'REJECTED'}
        )
        
        return Response(ActivityDataSerializer(record).data)

    @action(detail=True, methods=['post'])
    def update_override(self, request, pk=None):
        """Allows analysts to correct input errors and triggers automatic recalculation"""
        record = self.get_object()
        if record.is_locked:
            return Response(
                {"detail": "Record is locked and cannot be modified."},
                status=status.HTTP_400_BAD_REQUEST
            )
            
        analyst = request.user if request.user.is_authenticated else get_or_create_mock_analyst()
        
        # Extract override values
        new_quantity = request.data.get('raw_quantity')
        new_unit = request.data.get('raw_unit')
        new_date = request.data.get('raw_date', record.raw_date)
        
        if not new_quantity or not new_unit:
            return Response(
                {"detail": "Both raw_quantity and raw_unit must be provided for override."},
                status=status.HTTP_400_BAD_REQUEST
            )
            
        # Compile old values for Audit Log
        old_values = {
            'raw_quantity': record.raw_quantity,
            'raw_unit': record.raw_unit,
            'raw_date': record.raw_date,
            'normalized_quantity_co2e': str(record.normalized_quantity_co2e),
            'emission_factor_used': str(record.emission_factor_used),
            'status': record.status,
            'validation_errors': record.validation_errors
        }
        
        # Build modified raw payload to re-run normalization
        updated_payload = dict(record.raw_payload)
        
        # Map values according to source type
        source_type = record.data_source.source_type
        if source_type == 'SAP':
            # Support technical or German keys
            quantity_key = next((k for k in updated_payload if k.strip().lower() in ('menge', 'quantity')), 'MENGE')
            unit_key = next((k for k in updated_payload if k.strip().lower() in ('einheit', 'unit')), 'MEINS')
            date_key = next((k for k in updated_payload if k.strip().lower() in ('buchungsdatum', 'posting date')), 'BUDAT')
            
            updated_payload[quantity_key] = new_quantity
            updated_payload[unit_key] = new_unit
            updated_payload[date_key] = new_date
            
            normalized = normalize_sap_record(updated_payload)
            
        elif source_type == 'UTILITY':
            usage_key = next((k for k in updated_payload if 'usage' in k.lower() or k == 'USAGE'), 'Usage (kWh)')
            updated_payload[usage_key] = new_quantity
            
            # Reconstruct dates if range was changed in UI (usually passed as "START_DATE to END_DATE")
            if ' to ' in new_date:
                start_part, end_part = new_date.split(' to ')
                start_key = next((k for k in updated_payload if 'start' in k.lower() or k == 'START_DATE'), 'Service Start Date')
                end_key = next((k for k in updated_payload if 'end' in k.lower() or k == 'END_DATE'), 'Service End Date')
                updated_payload[start_key] = start_part.strip()
                updated_payload[end_key] = end_part.strip()
                
            normalized = normalize_utility_record(updated_payload)
            
        elif source_type == 'TRAVEL':
            category_key = next((k for k in updated_payload if 'category' in k.lower()), 'Expense Category')
            val_type = updated_payload.get(category_key, '').lower()
            
            if 'flight' in val_type or 'air' in val_type:
                # Flight distance override
                updated_payload['Distance'] = new_quantity
                updated_payload['Cabin Class'] = new_unit # unit holds the cabin class in UI overrides
            elif 'hotel' in val_type or 'stay' in val_type:
                updated_payload['Hotel Nights'] = new_quantity
            else:
                updated_payload['Distance'] = new_quantity
                
            normalized = normalize_travel_record(updated_payload)
            
        # Re-run validation status checks
        record_status, validation_errors = evaluate_record_status(normalized)
        
        # Save updated fields
        record.raw_payload = updated_payload
        record.raw_quantity = new_quantity
        record.raw_unit = new_unit
        record.raw_date = new_date
        record.normalized_quantity_co2e = normalized['normalized_quantity_co2e']
        record.emission_factor_used = normalized['emission_factor_used']
        record.validation_errors = validation_errors
        record.status = record_status
        record.save()
        
        new_values = {
            'raw_quantity': record.raw_quantity,
            'raw_unit': record.raw_unit,
            'raw_date': record.raw_date,
            'normalized_quantity_co2e': str(record.normalized_quantity_co2e),
            'emission_factor_used': str(record.emission_factor_used),
            'status': record.status,
            'validation_errors': record.validation_errors
        }
        
        AuditLog.objects.create(
            activity_data=record,
            user=analyst,
            action='UPDATE',
            old_values=old_values,
            new_values=new_values
        )
        
        return Response(ActivityDataSerializer(record).data)

    @action(detail=False, methods=['post'])
    def ingest_file(self, request):
        """Handles flat-file ingestion (CSV) for SAP and Electricity Utility records"""
        file_obj = request.FILES.get('file')
        source_id = request.data.get('data_source')
        organization_id = request.data.get('organization')
        
        if not file_obj or not source_id or not organization_id:
            return Response(
                {"detail": "File, data_source, and organization are all required fields."},
                status=status.HTTP_400_BAD_REQUEST
            )
            
        try:
            data_source = DataSource.objects.get(id=source_id)
            org = Organization.objects.get(id=organization_id)
        except Exception:
            return Response(
                {"detail": "Invalid data_source or organization ID."},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Parse CSV File
        try:
            decoded_file = file_obj.read().decode('utf-8-sig').splitlines()
            reader = csv.DictReader(decoded_file)
        except Exception as e:
            return Response(
                {"detail": f"Failed to parse CSV file: {str(e)}"},
                status=status.HTTP_400_BAD_REQUEST
            )

        created_records = []
        ingested_count = 0
        failed_count = 0
        
        analyst = request.user if request.user.is_authenticated else get_or_create_mock_analyst()

        for row in reader:
            # Skip empty rows
            if not any(row.values()):
                continue
                
            try:
                if data_source.source_type == 'SAP':
                    normalized = normalize_sap_record(row)
                elif data_source.source_type == 'UTILITY':
                    normalized = normalize_utility_record(row)
                else:
                    raise ValueError("This data source does not support file upload.")
                
                # Evaluate final validation status
                record_status, validation_errors = evaluate_record_status(normalized)
                
                record = ActivityData.objects.create(
                    organization=org,
                    data_source=data_source,
                    status=record_status,
                    scope=normalized['scope'],
                    category=normalized['category'],
                    raw_payload=row,
                    raw_quantity=normalized['raw_quantity'],
                    raw_unit=normalized['raw_unit'],
                    raw_date=normalized['raw_date'],
                    normalized_quantity_co2e=normalized['normalized_quantity_co2e'],
                    emission_factor_used=normalized['emission_factor_used'],
                    validation_errors=validation_errors
                )
                
                AuditLog.objects.create(
                    activity_data=record,
                    user=analyst,
                    action='CREATE',
                    new_values=ActivityDataSerializer(record).data
                )
                
                created_records.append(record)
                ingested_count += 1
            except Exception as ex:
                failed_count += 1
                
        return Response({
            "message": "Ingestion process completed.",
            "total_ingested": ingested_count,
            "total_failed": failed_count,
            "records": ActivityDataSerializer(created_records[:10], many=True).data # Return first 10 for feedback
        }, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['post'])
    def sync_travel_mock(self, request):
        """Simulates an API pull from Concur/Navan platforms, seeding realistic records"""
        source_id = request.data.get('data_source')
        organization_id = request.data.get('organization')
        
        if not source_id or not organization_id:
            return Response(
                {"detail": "data_source and organization IDs are required."},
                status=status.HTTP_400_BAD_REQUEST
            )
            
        try:
            data_source = DataSource.objects.get(id=source_id)
            org = Organization.objects.get(id=organization_id)
        except Exception:
            return Response(
                {"detail": "Invalid data_source or organization ID."},
                status=status.HTTP_400_BAD_REQUEST
            )
            
        if data_source.source_type != 'TRAVEL':
            return Response(
                {"detail": "Sync Concur action only allowed on TRAVEL source types."},
                status=status.HTTP_400_BAD_REQUEST
            )
            
        # Realistic Concur corporate travel records
        mock_concur_data = [
            {
                'Trip ID': 'CONCUR-948102',
                'Expense Category': 'Air Travel (Flight)',
                'Transaction Date': '2026-05-10',
                'Origin': 'JFK',
                'Destination': 'LAX',
                'Cabin Class': 'Business',
                'Amount': '1250.00',
                'Currency': 'USD'
            },
            {
                'Trip ID': 'CONCUR-948102',
                'Expense Category': 'Hotel Stay (Accommodation)',
                'Transaction Date': '2026-05-11',
                'Hotel Nights': '4',
                'Amount': '800.00',
                'Currency': 'USD'
            },
            {
                # Missing coordinates in DB airport - triggers fallback warning
                'Trip ID': 'CONCUR-948331',
                'Expense Category': 'Air Travel (Flight)',
                'Transaction Date': '2026-05-15',
                'Origin': 'TXL', 
                'Destination': 'FCO',
                'Cabin Class': 'Economy',
                'Amount': '320.00',
                'Currency': 'EUR'
            },
            {
                # Explicit Distance provided
                'Trip ID': 'CONCUR-948502',
                'Expense Category': 'Air Travel (Flight)',
                'Transaction Date': '2026-05-20',
                'Origin': 'ORD',
                'Destination': 'LHR',
                'Distance': '6350',
                'Cabin Class': 'Economy',
                'Amount': '950.00',
                'Currency': 'USD'
            },
            {
                # Car Rental
                'Trip ID': 'CONCUR-948502',
                'Expense Category': 'Rental Car (Ground)',
                'Transaction Date': '2026-05-22',
                'Amount': '120.00',
                'Currency': 'USD'
            },
            {
                # Malformed trip (Trigger FAILED check due to negative distance or zero)
                'Trip ID': 'CONCUR-FAIL-01',
                'Expense Category': 'Air Travel (Flight)',
                'Transaction Date': '2026-05-24',
                'Origin': 'SFO',
                'Destination': 'SFO',
                'Distance': '0',
                'Cabin Class': 'Economy',
                'Amount': '0.00',
                'Currency': 'USD'
            }
        ]

        created_records = []
        analyst = request.user if request.user.is_authenticated else get_or_create_mock_analyst()

        for row in mock_concur_data:
            normalized = normalize_travel_record(row)
            record_status, validation_errors = evaluate_record_status(normalized)
            
            record = ActivityData.objects.create(
                organization=org,
                data_source=data_source,
                status=record_status,
                scope=normalized['scope'],
                category=normalized['category'],
                raw_payload=row,
                raw_quantity=normalized['raw_quantity'],
                raw_unit=normalized['raw_unit'],
                raw_date=normalized['raw_date'],
                normalized_quantity_co2e=normalized['normalized_quantity_co2e'],
                emission_factor_used=normalized['emission_factor_used'],
                validation_errors=validation_errors
            )
            
            AuditLog.objects.create(
                activity_data=record,
                user=analyst,
                action='CREATE',
                new_values=ActivityDataSerializer(record).data
            )
            
            created_records.append(record)

        return Response({
            "message": "Mock API Sync completed.",
            "total_synced": len(mock_concur_data),
            "records": ActivityDataSerializer(created_records, many=True).data
        }, status=status.HTTP_201_CREATED)
