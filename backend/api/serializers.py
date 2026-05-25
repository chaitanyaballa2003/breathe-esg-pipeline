from rest_framework import serializers
from django.contrib.auth.models import User
from .models import Organization, DataSource, ActivityData, AuditLog

class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'first_name', 'last_name']

class OrganizationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Organization
        fields = '__all__'

class DataSourceSerializer(serializers.ModelSerializer):
    source_type_display = serializers.CharField(source='get_source_type_display', read_only=True)
    
    class Meta:
        model = DataSource
        fields = ['id', 'organization', 'source_type', 'source_type_display', 'name', 'status', 'created_at']

class AuditLogSerializer(serializers.ModelSerializer):
    user_detail = UserSerializer(source='user', read_only=True)
    
    class Meta:
        model = AuditLog
        fields = ['id', 'activity_data', 'user', 'user_detail', 'action', 'old_values', 'new_values', 'timestamp']

class ActivityDataSerializer(serializers.ModelSerializer):
    data_source_detail = DataSourceSerializer(source='data_source', read_only=True)
    audit_trail = AuditLogSerializer(many=True, read_only=True)
    approved_by_detail = UserSerializer(source='approved_by', read_only=True)
    
    class Meta:
        model = ActivityData
        fields = [
            'id', 'organization', 'data_source', 'data_source_detail', 
            'status', 'scope', 'category', 'raw_payload', 
            'raw_quantity', 'raw_unit', 'raw_date', 
            'normalized_quantity_co2e', 'emission_factor_used', 
            'validation_errors', 'approved_by', 'approved_by_detail', 
            'approved_at', 'is_locked', 'created_at', 'updated_at', 
            'audit_trail'
        ]
        read_only_fields = ['is_locked', 'approved_at', 'approved_by', 'validation_errors', 'normalized_quantity_co2e', 'emission_factor_used']
