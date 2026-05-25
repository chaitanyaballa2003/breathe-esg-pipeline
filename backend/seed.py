import os
import django
from decimal import Decimal
from datetime import datetime, date

# Configure Django Environment
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'esg_project.settings')
django.setup()

from django.contrib.auth.models import User
from api.models import Organization, DataSource, ActivityData, AuditLog
from api.views import get_or_create_mock_analyst
from api.services.normalization import (
    normalize_sap_record, normalize_utility_record, normalize_travel_record
)
from api.services.validation import evaluate_record_status

def make_serializable(data):
    """Helper to convert non-serializable objects (date, datetime, Decimal) to standard JSON types"""
    if isinstance(data, dict):
        return {k: make_serializable(v) for k, v in data.items()}
    elif isinstance(data, list):
        return [make_serializable(item) for item in data]
    elif isinstance(data, (datetime, date)):
        return data.isoformat()
    elif isinstance(data, Decimal):
        return float(data)
    return data

def seed_data():
    print("Starting database seeding...")
    
    # 1. Ensure Analyst User exists
    analyst = get_or_create_mock_analyst()
    print(f"Verified analyst user: {analyst.username}")
    
    # Ensure superuser exists for administration
    if not User.objects.filter(username='admin').exists():
        User.objects.create_superuser('admin', 'admin@breatheesg.com', 'breatheesg2026')
        print("Created superuser 'admin' (password: breatheesg2026)")

    # 2. Create Organization (Tenant)
    org, created = Organization.objects.get_or_create(
        name="Global Enterprises Inc."
    )
    print(f"Tenant: {org.name} (ID: {org.id})")

    # 3. Create Data Sources
    sap_src, _ = DataSource.objects.get_or_create(
        organization=org,
        source_type='SAP',
        defaults={'name': 'SAP ERP Fuel Procurement', 'status': 'ACTIVE'}
    )
    
    utility_src, _ = DataSource.objects.get_or_create(
        organization=org,
        source_type='UTILITY',
        defaults={'name': 'PG&E Electricity Portal', 'status': 'ACTIVE'}
    )
    
    travel_src, _ = DataSource.objects.get_or_create(
        organization=org,
        source_type='TRAVEL',
        defaults={'name': 'Concur Travel Integration', 'status': 'ACTIVE'}
    )
    print("Created Data Sources.")

    # Clear existing Activity Data & Audit Trails to ensure clean seed
    ActivityData.objects.all().delete()
    AuditLog.objects.all().delete()
    print("Cleared existing records.")

    # 4. Seed SAP Data
    sap_rows = [
        # Normal Diesel Record
        {
            'MBLNR': '5001048201',
            'BUDAT': '2026-04-10',
            'MATNR': 'MAT-D100',
            'MENGE': '12500',
            'MEINS': 'L',
            'WERKS': '1000',
            'MAKTX': 'DIESEL FUEL FOR FORKLIFTS',
            'DMBTR': '18750.00'
        },
        # Normal Heating Oil (German Headers)
        {
            'Materialbeleg': '5001048202',
            'Buchungsdatum': '12.04.2026',
            'Material': 'MAT-H200',
            'Menge': '4300',
            'Einheit': 'L',
            'Werk': '2000',
            'Materialbezeichnung': 'Heizöl Extra Leicht',
            'Betrag': '6100.00'
        },
        # Suspicious High Quantity Diesel
        {
            'MBLNR': '5001048500',
            'BUDAT': '2026-05-02',
            'MATNR': 'MAT-D100',
            'MENGE': '85000', # Exceeds 50,000 threshold -> Suspicious
            'MEINS': 'L',
            'WERKS': '3000',
            'MAKTX': 'DIESEL FUEL IN BULK',
            'DMBTR': '112000.00'
        },
        # Failed Record (Negative quantity)
        {
            'MBLNR': '5001048999',
            'BUDAT': '2026-05-18',
            'MATNR': 'MAT-D100',
            'MENGE': '-500', # Negative quantity -> Failed
            'MEINS': 'L',
            'WERKS': '1000',
            'MAKTX': 'DIESEL FUEL CORRECTION',
            'DMBTR': '-750.00'
        }
    ]

    for row in sap_rows:
        norm = normalize_sap_record(row)
        stat, errors = evaluate_record_status(norm)
        
        # Make one normal record already Approved to show locked audit history
        is_approved = (row.get('MBLNR') == '5001048201')
        
        record = ActivityData.objects.create(
            organization=org,
            data_source=sap_src,
            status='APPROVED' if is_approved else stat,
            scope=norm['scope'],
            category=norm['category'],
            raw_payload=row,
            raw_quantity=norm['raw_quantity'],
            raw_unit=norm['raw_unit'],
            raw_date=norm['raw_date'],
            normalized_quantity_co2e=norm['normalized_quantity_co2e'],
            emission_factor_used=norm['emission_factor_used'],
            validation_errors=errors,
            is_locked=is_approved,
            approved_by=analyst if is_approved else None,
            approved_at=datetime.now() if is_approved else None
        )
        
        AuditLog.objects.create(
            activity_data=record,
            user=analyst,
            action='CREATE',
            new_values=make_serializable(norm)
        )
        
        if is_approved:
            AuditLog.objects.create(
                activity_data=record,
                user=analyst,
                action='APPROVE',
                old_values={'status': stat, 'is_locked': False},
                new_values={'status': 'APPROVED', 'is_locked': True}
            )

    print("Ingested SAP seed data.")

    # 5. Seed Utility Data
    utility_rows = [
        # Normal utility billing spanning 2 months
        {
            'Account Number': '98401275-1',
            'Meter Number': 'METER-99120',
            'Service Start Date': '2026-04-12',
            'Service End Date': '2026-05-11', # 30 days total (19 in Apr, 11 in May)
            'Usage (kWh)': '28500',
            'Zip Code': '94103', # California CAMX -> cleaner grid mix
            'Tariff Code': 'E-19'
        },
        # Long period bill (Suspicious duration)
        {
            'Account Number': '98401275-2',
            'Meter Number': 'METER-99121',
            'Service Start Date': '2026-03-01',
            'Service End Date': '2026-04-20', # 51 days total -> Suspicious
            'Usage (kWh)': '15000',
            'Zip Code': '75001', # Texas
            'Tariff Code': 'ERCOT-COMM'
        }
    ]

    for row in utility_rows:
        norm = normalize_utility_record(row)
        stat, errors = evaluate_record_status(norm)
        
        # Save split details inside raw_payload for dashboard rendering
        payload_with_splits = dict(row)
        payload_with_splits['calendar_breakdown'] = norm.get('calendar_breakdown')
        
        record = ActivityData.objects.create(
            organization=org,
            data_source=utility_src,
            status=stat,
            scope=norm['scope'],
            category=norm['category'],
            raw_payload=payload_with_splits,
            raw_quantity=norm['raw_quantity'],
            raw_unit=norm['raw_unit'],
            raw_date=norm['raw_date'],
            normalized_quantity_co2e=norm['normalized_quantity_co2e'],
            emission_factor_used=norm['emission_factor_used'],
            validation_errors=errors
        )
        
        AuditLog.objects.create(
            activity_data=record,
            user=analyst,
            action='CREATE',
            new_values=make_serializable(norm)
        )
        
    print("Ingested Utility seed data.")

    # 6. Seed Corporate Travel Data
    travel_rows = [
        # Flight JFK -> LAX
        {
            'Trip ID': 'CONCUR-948102',
            'Expense Category': 'Air Travel',
            'Transaction Date': '2026-05-10',
            'Origin': 'JFK',
            'Destination': 'LAX',
            'Cabin Class': 'Business', # High emissions
            'Amount': '1250.00'
        },
        # Hotel stay
        {
            'Trip ID': 'CONCUR-948102',
            'Expense Category': 'Hotel Stay',
            'Transaction Date': '2026-05-11',
            'Hotel Nights': '4',
            'Amount': '800.00'
        }
    ]

    for row in travel_rows:
        norm = normalize_travel_record(row)
        stat, errors = evaluate_record_status(norm)
        
        record = ActivityData.objects.create(
            organization=org,
            data_source=travel_src,
            status=stat,
            scope=norm['scope'],
            category=norm['category'],
            raw_payload=row,
            raw_quantity=norm['raw_quantity'],
            raw_unit=norm['raw_unit'],
            raw_date=norm['raw_date'],
            normalized_quantity_co2e=norm['normalized_quantity_co2e'],
            emission_factor_used=norm['emission_factor_used'],
            validation_errors=errors
        )
        
        AuditLog.objects.create(
            activity_data=record,
            user=analyst,
            action='CREATE',
            new_values=make_serializable(norm)
        )

    print("Ingested Travel seed data.")
    print("Database seeding completed successfully!")

if __name__ == '__main__':
    seed_data()
