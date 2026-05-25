import re
import math
from datetime import datetime, timedelta
from decimal import Decimal

# IATA Airport Coordinates database for Great Circle Distance calculation
AIRPORT_COORDINATES = {
    'JFK': (40.6413, -73.7781),
    'LAX': (33.9416, -118.4085),
    'SFO': (37.6213, -122.3790),
    'ORD': (41.9742, -87.9073),
    'LHR': (51.4700, -0.4543),
    'DXB': (25.2532, 55.3657),
    'CDG': (49.0097, 2.5479),
    'SIN': (1.3644, 103.9915),
    'BOM': (19.0896, 72.8656),
    'Syd': (-33.9461, 151.1772),
    'SYD': (-33.9461, 151.1772),
}

# Standard Emission Factors
EMISSION_FACTORS = {
    # Scope 1 - Direct Fuels (tCO2e per unit)
    'DIESEL_L': Decimal('0.00268'),     # 2.68 kg CO2e / L
    'DIESEL_GAL': Decimal('0.01015'),   # 10.15 kg CO2e / gallon
    'HEATING_OIL_L': Decimal('0.00253'),# 2.53 kg CO2e / L
    'NATURAL_GAS_M3': Decimal('0.00191'),# 1.91 kg CO2e / m3
    
    # Scope 2 - Electricity (tCO2e per kWh)
    'ELECTRICITY_KWH': Decimal('0.000385'), # Standard average grid mix
    
    # Scope 3 - Corporate Travel
    'FLIGHT_KM_PAX': Decimal('0.000115'),   # 0.115 kg CO2e / km
    'HOTEL_NIGHT': Decimal('0.0204'),       # 20.4 kg CO2e / night (average US hotel)
    'RENTAL_CAR_KM': Decimal('0.000175'),   # 0.175 kg CO2e / km (average petrol car)
}

# Plant Location Lookup mapping standard SAP WERKS to physical facilities
PLANT_LOOKUP = {
    '1000': 'Munich HQ & Research Center',
    '2000': 'Hamburg Manufacturing Plant',
    '3000': 'Stuttgart Assembly & Logistics',
    '4000': 'Frankfurt Corporate Office',
}

# German Column Header Mapping for SAP Files
GERMAN_HEADER_MAP = {
    'materialbeleg': 'MBLNR',
    'buchungsdatum': 'BUDAT',
    'material': 'MATNR',
    'menge': 'MENGE',
    'einheit': 'MEINS',
    'werk': 'WERKS',
    'materialbezeichnung': 'MAKTX',
    'betrag': 'DMBTR',
    'posting date': 'BUDAT',
    'material number': 'MATNR',
    'quantity': 'MENGE',
    'unit': 'MEINS',
    'plant': 'WERKS',
    'description': 'MAKTX',
    'amount': 'DMBTR'
}

def calculate_great_circle_distance(lat1, lon1, lat2, lon2):
    """Calculates distance between two points in kilometers using Haversine formula"""
    R = 6371.0  # Earth radius in kilometers
    
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    delta_phi = math.radians(lat2 - lat1)
    delta_lambda = math.radians(lon2 - lon1)
    
    a = math.sin(delta_phi / 2.0) ** 2 + \
        math.cos(phi1) * math.cos(phi2) * \
        math.sin(delta_lambda / 2.0) ** 2
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    
    return R * c

def normalize_sap_record(raw_row):
    """
    Normalizes a row representing SAP fuel & procurement documents.
    Accepts standard technical fields or mapped German column headers.
    """
    # Canonicalize headers (lowercase and strip spaces)
    normalized_row = {GERMAN_HEADER_MAP.get(k.strip().lower(), k.strip().upper()): v for k, v in raw_row.items()}
    
    # Required parameters
    menge = normalized_row.get('MENGE')
    meins = str(normalized_row.get('MEINS', '')).strip().upper()
    maktx = str(normalized_row.get('MAKTX', '')).strip().lower()
    werks = str(normalized_row.get('WERKS', '')).strip()
    budat = str(normalized_row.get('BUDAT', '')).strip()
    
    validation_errors = []
    
    # Parse Quantity
    try:
        quantity = Decimal(str(menge).replace(',', '')) if menge else Decimal('0.0')
    except Exception:
        quantity = Decimal('0.0')
        validation_errors.append("Invalid quantity format in SAP record.")
        
    # Map Facility (Plant WERKS)
    facility = PLANT_LOOKUP.get(werks, f"Unknown SAP Plant ({werks})")
    if werks not in PLANT_LOOKUP:
        validation_errors.append(f"Unrecognized SAP Plant code '{werks}'. Applied generic mapping.")

    # Parse Date
    parsed_date = None
    for date_fmt in ('%Y%m%d', '%d.%m.%Y', '%Y-%m-%d', '%m/%d/%Y'):
        try:
            parsed_date = datetime.strptime(budat, date_fmt).date()
            break
        except ValueError:
            continue
            
    if not parsed_date:
        validation_errors.append(f"Failed to parse date '{budat}'. Must be in YYYYMMDD, DD.MM.YYYY, or YYYY-m-d.")
        parsed_date = datetime.now().date()
        
    # Determine Fuel Type, Scope and Carbon calculation
    scope = 'SCOPE_1'
    category = 'Stationary Combustion (Procured Fuel)'
    emissions = Decimal('0.0')
    factor = Decimal('0.0')
    
    # Simple heuristic to identify fuel types in Material Description (MAKTX)
    if 'diesel' in maktx:
        if meins in ('L', 'LTR', 'LITRE', 'LITRES'):
            factor = EMISSION_FACTORS['DIESEL_L']
        elif meins in ('GAL', 'GALLON', 'GALLONS'):
            factor = EMISSION_FACTORS['DIESEL_GAL']
        else:
            factor = EMISSION_FACTORS['DIESEL_L']
            validation_errors.append(f"Unrecognized volume unit '{meins}' for Diesel. Defaulted to Liters.")
        emissions = quantity * factor
    elif 'heating oil' in maktx or 'heizöl' in maktx or 'heizoel' in maktx:
        factor = EMISSION_FACTORS['HEATING_OIL_L']
        if meins not in ('L', 'LTR', 'LITRE', 'LITRES'):
            validation_errors.append(f"Expected Liters ('L') for Heating Oil, got '{meins}'. Calculated using standard Liter factor.")
        emissions = quantity * factor
    elif 'natural gas' in maktx or 'erdgas' in maktx:
        factor = EMISSION_FACTORS['NATURAL_GAS_M3']
        if meins not in ('M3', 'M3 ', 'CUM'):
            validation_errors.append(f"Expected cubic meters ('M3') for Natural Gas, got '{meins}'. Calculated using standard M3 factor.")
        emissions = quantity * factor
    else:
        validation_errors.append(f"Material description '{maktx}' does not match known fuel categories (Diesel, Heating Oil, Natural Gas). Assuming generic Scope 1 factor.")
        factor = Decimal('0.002') # Fallback generic emission factor
        emissions = quantity * factor

    # Flag highly suspicious quantities
    if quantity > 50000:
        validation_errors.append(f"High procurement quantity alert: {quantity} {meins} exceeds usual batch threshold of 50,000 units.")

    return {
        'scope': scope,
        'category': category,
        'raw_quantity': str(menge),
        'raw_unit': meins,
        'raw_date': budat,
        'parsed_date': parsed_date,
        'facility': facility,
        'normalized_quantity_co2e': emissions,
        'emission_factor_used': factor,
        'validation_errors': validation_errors
    }


def normalize_utility_record(raw_row):
    """
    Normalizes utility electricity records.
    Accomplishes proportional calendar month splitting for billing cycles.
    """
    acc_num = raw_row.get('Account Number', raw_row.get('ACCOUNT', ''))
    meter_num = raw_row.get('Meter Number', raw_row.get('METER', ''))
    start_str = raw_row.get('Service Start Date', raw_row.get('START_DATE', ''))
    end_str = raw_row.get('Service End Date', raw_row.get('END_DATE', ''))
    usage_str = raw_row.get('Usage (kWh)', raw_row.get('USAGE', '0'))
    zip_code = raw_row.get('Zip Code', raw_row.get('ZIP', ''))

    validation_errors = []
    
    # Parse Usage
    try:
        usage = Decimal(str(usage_str).replace(',', ''))
    except Exception:
        usage = Decimal('0.0')
        validation_errors.append("Invalid usage (kWh) format.")

    # Parse Dates
    start_date, end_date = None, None
    for date_fmt in ('%Y-%m-%d', '%m/%d/%Y', '%d.%m.%Y'):
        try:
            if not start_date:
                start_date = datetime.strptime(str(start_str).strip(), date_fmt).date()
            if not end_date:
                end_date = datetime.strptime(str(end_str).strip(), date_fmt).date()
        except ValueError:
            continue

    if not start_date or not end_date:
        validation_errors.append("Could not parse start or end date.")
        start_date = datetime.now().date() - timedelta(days=30)
        end_date = datetime.now().date()

    # Calculate proportional billing split across calendar months
    total_days = (end_date - start_date).days + 1
    if total_days <= 0:
        validation_errors.append("Service end date must be after service start date.")
        total_days = 30
        
    daily_usage = usage / Decimal(str(total_days))
    
    # Distribute usage across months
    calendar_distribution = {}
    current_date = start_date
    while current_date <= end_date:
        month_key = current_date.strftime('%Y-%m') # e.g. "2026-04"
        calendar_distribution[month_key] = calendar_distribution.get(month_key, 0) + 1
        current_date += timedelta(days=1)
        
    monthly_split_details = []
    for month, days in calendar_distribution.items():
        month_usage = daily_usage * Decimal(str(days))
        monthly_split_details.append({
            'month': month,
            'days_in_month': days,
            'proportional_usage_kwh': float(month_usage.quantize(Decimal('0.01')))
        })

    # Scope 2 Calculations
    factor = EMISSION_FACTORS['ELECTRICITY_KWH']
    
    # eGRID subregion mock lookup based on ZIP code
    if zip_code:
        zip_str = str(zip_code).strip()
        if zip_str.startswith('9'): # California (CAMX)
            factor = Decimal('0.000210') # Clean grid (high solar/hydro)
            validation_errors.append("Mapped ZIP to California CAMX grid (low carbon mix applied).")
        elif zip_str.startswith('7'): # Texas (ERCOT)
            factor = Decimal('0.000395') # Standard grid
            validation_errors.append("Mapped ZIP to ERCOT Texas grid (applied region average).")
        elif zip_str.startswith('1'): # Northeast (NYUP)
            factor = Decimal('0.000155')
            validation_errors.append("Mapped ZIP to NYUP grid (hydropower-heavy average applied).")
        else:
            validation_errors.append("Zip code did not match known subregions. Applied US national average grid factor.")
    else:
        validation_errors.append("No Zip Code provided. Applied US national average grid factor.")

    emissions = usage * factor

    # Flag suspicious billing duration or size
    if total_days > 45:
        validation_errors.append(f"Long billing cycle alert: Period spans {total_days} days (should normally be ~30 days).")
    if usage > 100000:
        validation_errors.append(f"High consumption alert: Electricity usage of {usage} kWh exceeds facilities threshold.")

    return {
        'scope': 'SCOPE_2',
        'category': 'Purchased Electricity',
        'raw_quantity': str(usage_str),
        'raw_unit': 'kWh',
        'raw_date': f"{start_str} to {end_str}",
        'parsed_date': start_date,
        'facility': f"Account: {acc_num} | Meter: {meter_num}",
        'normalized_quantity_co2e': emissions,
        'emission_factor_used': factor,
        'validation_errors': validation_errors,
        'calendar_breakdown': monthly_split_details
    }


def normalize_travel_record(raw_row):
    """
    Normalizes travel booking records (flights, hotels, rental cars).
    Resolves missing flight distances by calculating Great Circle Distance between airport codes.
    Applies cabin class weightings for flight calculations.
    """
    expense_cat = str(raw_row.get('Expense Category', raw_row.get('CATEGORY', ''))).strip().lower()
    amount_str = raw_row.get('Amount', '0')
    trans_date = raw_row.get('Transaction Date', raw_row.get('DATE', ''))
    origin = str(raw_row.get('Origin', '')).strip().upper()
    destination = str(raw_row.get('Destination', '')).strip().upper()
    cabin_class = str(raw_row.get('Cabin Class', raw_row.get('CLASS', 'Economy'))).strip().lower()
    hotel_nights = raw_row.get('Hotel Nights', raw_row.get('NIGHTS', '0'))
    distance_given = raw_row.get('Distance', None)

    validation_errors = []
    
    # Parse Date
    parsed_date = None
    for date_fmt in ('%Y-%m-%d', '%m/%d/%Y', '%d.%m.%Y'):
        try:
            parsed_date = datetime.strptime(str(trans_date).strip(), date_fmt).date()
            break
        except ValueError:
            continue
            
    if not parsed_date:
        parsed_date = datetime.now().date()
        validation_errors.append("Invalid transaction date format. Standardized to today.")

    scope = 'SCOPE_3'
    category = 'Category 6: Business Travel'
    emissions = Decimal('0.0')
    factor = Decimal('0.0')
    facility = "Corporate Travel"
    raw_qty_desc = "0"
    raw_unit_desc = "Units"
    
    if 'flight' in expense_cat or 'air' in expense_cat:
        # Flight logic
        distance_km = 0.0
        
        # Check if distance is explicitly provided
        if distance_given:
            try:
                distance_km = float(str(distance_given).replace(',', ''))
                validation_errors.append(f"Using explicitly provided flight distance: {distance_km} km.")
            except ValueError:
                pass
                
        # If no distance or invalid distance, calculate via airport codes
        if distance_km <= 0.0:
            if origin in AIRPORT_COORDINATES and destination in AIRPORT_COORDINATES:
                lat1, lon1 = AIRPORT_COORDINATES[origin]
                lat2, lon2 = AIRPORT_COORDINATES[destination]
                distance_km = calculate_great_circle_distance(lat1, lon1, lat2, lon2)
                validation_errors.append(f"Calculated Great Circle Distance from {origin} to {destination}: {int(distance_km)} km.")
            else:
                # Fallback if airports are missing
                distance_km = 1200.0  # Assumed standard medium-haul flight
                validation_errors.append(f"Origin '{origin}' or Destination '{destination}' not in system database. Defaulted to standard 1,200 km flight.")

        # Class multiplier
        class_multiplier = Decimal('1.0')
        if 'business' in cabin_class:
            class_multiplier = Decimal('2.9')
            validation_errors.append("Business Class multiplier (2.9x emissions) applied due to cabin space consumption.")
        elif 'first' in cabin_class:
            class_multiplier = Decimal('4.0')
            validation_errors.append("First Class multiplier (4.0x emissions) applied due to premium cabin space consumption.")
        elif 'premium' in cabin_class:
            class_multiplier = Decimal('1.5')
            validation_errors.append("Premium Economy multiplier (1.5x) applied.")
            
        factor = EMISSION_FACTORS['FLIGHT_KM_PAX'] * class_multiplier
        emissions = Decimal(str(distance_km)) * factor
        
        raw_qty_desc = str(int(distance_km))
        raw_unit_desc = f"km ({cabin_class.title()})"
        facility = f"Flight: {origin} -> {destination}"

    elif 'hotel' in expense_cat or 'stay' in expense_cat:
        # Hotel stays
        try:
            nights = int(float(str(hotel_nights)))
        except ValueError:
            nights = 1
            validation_errors.append("Invalid hotel nights format. Defaulted to 1 night.")
            
        factor = EMISSION_FACTORS['HOTEL_NIGHT']
        emissions = Decimal(str(nights)) * factor
        raw_qty_desc = str(nights)
        raw_unit_desc = "Nights"
        facility = "Hotel Stay"
        
    elif 'car' in expense_cat or 'rental' in expense_cat or 'drive' in expense_cat:
        # Rental car ground travel
        distance_km = 150.0 # Assumed default distance for short car rental
        factor = EMISSION_FACTORS['RENTAL_CAR_KM']
        emissions = Decimal(str(distance_km)) * factor
        raw_qty_desc = str(distance_km)
        raw_unit_desc = "km (Rental Car)"
        facility = "Rental Car Ground Transport"
        
    else:
        validation_errors.append(f"Expense category '{expense_cat}' not recognized. Assuming standard ground taxi category.")
        factor = EMISSION_FACTORS['RENTAL_CAR_KM']
        emissions = Decimal('15.0') * factor
        raw_qty_desc = "15"
        raw_unit_desc = "km (Taxi)"

    return {
        'scope': scope,
        'category': category,
        'raw_quantity': raw_qty_desc,
        'raw_unit': raw_unit_desc,
        'raw_date': trans_date,
        'parsed_date': parsed_date,
        'facility': facility,
        'normalized_quantity_co2e': emissions,
        'emission_factor_used': factor,
        'validation_errors': validation_errors
    }
