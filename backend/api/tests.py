from django.test import TestCase
from decimal import Decimal
from datetime import date
from api.services.normalization import (
    normalize_sap_record, normalize_utility_record, normalize_travel_record
)
from api.services.validation import evaluate_record_status

class EsgNormalizationTests(TestCase):
    
    def test_sap_normalization_diesel_liters(self):
        """Tests that a standard SAP Diesel record in Liters calculates correctly"""
        raw_row = {
            'MBLNR': '5001048201',
            'BUDAT': '2026-04-10',
            'MATNR': 'MAT-D100',
            'MENGE': '10000',
            'MEINS': 'L',
            'WERKS': '1000',
            'MAKTX': 'DIESEL FUEL',
            'DMBTR': '15000.00'
        }
        
        normalized = normalize_sap_record(raw_row)
        
        self.assertEqual(normalized['scope'], 'SCOPE_1')
        self.assertEqual(normalized['category'], 'Stationary Combustion (Procured Fuel)')
        self.assertEqual(normalized['raw_quantity'], '10000')
        self.assertEqual(normalized['raw_unit'], 'L')
        self.assertEqual(normalized['facility'], 'Munich HQ & Research Center')
        
        # 10000 L * 0.00268 tCO2e/L = 26.8 tCO2e
        self.assertAlmostEqual(float(normalized['normalized_quantity_co2e']), 26.8)
        self.assertEqual(normalized['validation_errors'], [])

    def test_sap_german_headers_heating_oil(self):
        """Tests SAP German column translation and heating oil factor calculations"""
        raw_row = {
            'Materialbeleg': '5001048202',
            'Buchungsdatum': '12.04.2026',
            'Material': 'MAT-H200',
            'Menge': '2000',
            'Einheit': 'L',
            'Werk': '2000',
            'Materialbezeichnung': 'Heizöl Extra Leicht',
            'Betrag': '2800.00'
        }
        
        normalized = normalize_sap_record(raw_row)
        
        self.assertEqual(normalized['scope'], 'SCOPE_1')
        self.assertEqual(normalized['raw_quantity'], '2000')
        self.assertEqual(normalized['facility'], 'Hamburg Manufacturing Plant')
        
        # 2000 L * 0.00253 tCO2e/L = 5.06 tCO2e
        self.assertAlmostEqual(float(normalized['normalized_quantity_co2e']), 5.06)

    def test_utility_calendar_month_distribution(self):
        """Tests that electricity usage is proportionally split across calendar months"""
        raw_row = {
            'Account Number': '12345678',
            'Meter Number': 'METER-X',
            'Service Start Date': '2026-04-15',
            'Service End Date': '2026-05-14', # 30 days total (16 in Apr, 14 in May)
            'Usage (kWh)': '3000',
            'Zip Code': '94103'
        }
        
        normalized = normalize_utility_record(raw_row)
        
        self.assertEqual(normalized['scope'], 'SCOPE_2')
        self.assertEqual(normalized['raw_unit'], 'kWh')
        
        # Verify splits
        breakdown = normalized['calendar_breakdown']
        self.assertEqual(len(breakdown), 2)
        
        # April split: 3000 / 30 * 16 = 1600 kWh
        april_data = next(b for b in breakdown if b['month'] == '2026-04')
        self.assertAlmostEqual(april_data['proportional_usage_kwh'], 1600.0)
        self.assertEqual(april_data['days_in_month'], 16)
        
        # May split: 3000 / 30 * 14 = 1400 kWh
        may_data = next(b for b in breakdown if b['month'] == '2026-05')
        self.assertAlmostEqual(may_data['proportional_usage_kwh'], 1400.0)
        self.assertEqual(may_data['days_in_month'], 14)

    def test_travel_great_circle_distance(self):
        """Tests corporate travel flight calculations via Haversine airport distance"""
        raw_row = {
            'Trip ID': 'TRIP-771',
            'Expense Category': 'Air Travel',
            'Transaction Date': '2026-05-10',
            'Origin': 'JFK',
            'Destination': 'LAX',
            'Cabin Class': 'Business', # 2.9x multiplier
            'Amount': '1200.00'
        }
        
        normalized = normalize_travel_record(raw_row)
        
        self.assertEqual(normalized['scope'], 'SCOPE_3')
        
        # Great circle distance JFK <-> LAX is roughly 3974 km
        distance = float(normalized['raw_quantity'])
        self.assertTrue(3900 < distance < 4000)
        
        # Standard factor (0.000115) * 2.9 * distance
        expected_emissions = distance * 0.000115 * 2.9
        self.assertAlmostEqual(float(normalized['normalized_quantity_co2e']), expected_emissions, places=2)

    def test_pipeline_validation_failed_status(self):
        """Tests that records with critical errors are assigned FAILED status"""
        raw_row = {
            'MBLNR': '5001048201',
            'BUDAT': '2026-04-10',
            'MENGE': '-250', # Negative quantity -> Failed
            'MEINS': 'L',
            'WERKS': '1000',
            'MAKTX': 'DIESEL FUEL',
            'DMBTR': '-375.00'
        }
        
        norm = normalize_sap_record(raw_row)
        status, errors = evaluate_record_status(norm)
        
        self.assertEqual(status, 'FAILED')
        self.assertTrue(any("negative" in err.lower() for err in errors))
