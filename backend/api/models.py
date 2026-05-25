import uuid
from django.db import models
from django.contrib.auth.models import User

class Organization(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name

class DataSource(models.Model):
    SOURCE_TYPES = [
        ('SAP', 'SAP ERP Procurement'),
        ('UTILITY', 'Electricity Utility Portal'),
        ('TRAVEL', 'Corporate Travel Platform (Concur/Navan)'),
    ]
    STATUS_CHOICES = [
        ('ACTIVE', 'Active'),
        ('INACTIVE', 'Inactive'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name='data_sources')
    source_type = models.CharField(max_length=10, choices=SOURCE_TYPES)
    name = models.CharField(max_length=255)
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='ACTIVE')
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.name} ({self.get_source_type_display()})"

class ActivityData(models.Model):
    STATUS_CHOICES = [
        ('PENDING', 'Pending Review'),
        ('APPROVED', 'Approved'),
        ('REJECTED', 'Rejected'),
        ('SUSPICIOUS', 'Flagged as Suspicious'),
    ]
    SCOPE_CHOICES = [
        ('SCOPE_1', 'Scope 1 - Direct Emissions'),
        ('SCOPE_2', 'Scope 2 - Indirect (Electricity)'),
        ('SCOPE_3', 'Scope 3 - Value Chain (Travel)'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name='activity_data')
    data_source = models.ForeignKey(DataSource, on_delete=models.CASCADE, related_name='records')
    
    status = models.CharField(max_length=15, choices=STATUS_CHOICES, default='PENDING')
    scope = models.CharField(max_length=10, choices=SCOPE_CHOICES)
    category = models.CharField(max_length=255) # e.g., "Stationary Combustion", "Purchased Electricity", "Business Travel"
    
    # Raw Input Storage (Preserves original data from files/APIs)
    raw_payload = models.JSONField(help_text="Original unmodified raw record structure")
    raw_quantity = models.CharField(max_length=100, null=True, blank=True)
    raw_unit = models.CharField(max_length=50, null=True, blank=True)
    raw_date = models.CharField(max_length=100, null=True, blank=True)
    
    # Normalized & Calculated Data
    normalized_quantity_co2e = models.DecimalField(max_digits=18, decimal_places=6, default=0.0, help_text="Emissions in metric tonnes of CO2 equivalent (tCO2e)")
    emission_factor_used = models.DecimalField(max_digits=12, decimal_places=6, default=0.0)
    validation_errors = models.JSONField(default=list, blank=True, help_text="List of validation errors or warnings")
    
    # Audit & Approval Fields
    approved_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='approved_records')
    approved_at = models.DateTimeField(null=True, blank=True)
    is_locked = models.BooleanField(default=False, help_text="True once approved, locking from modifications without admin override")
    
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.category} - {self.normalized_quantity_co2e} tCO2e ({self.status})"

class AuditLog(models.Model):
    ACTIONS = [
        ('CREATE', 'Created Record'),
        ('UPDATE', 'Modified Fields'),
        ('APPROVE', 'Approved & Locked'),
        ('REJECT', 'Rejected Record'),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    activity_data = models.ForeignKey(ActivityData, on_delete=models.CASCADE, related_name='audit_trail')
    user = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True)
    action = models.CharField(max_length=10, choices=ACTIONS)
    old_values = models.JSONField(default=dict, blank=True)
    new_values = models.JSONField(default=dict, blank=True)
    timestamp = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.action} on {self.activity_data.id} by {self.user} at {self.timestamp}"
