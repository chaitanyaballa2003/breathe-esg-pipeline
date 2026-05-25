from decimal import Decimal

def evaluate_record_status(normalized_data):
    """
    Evaluates the parsed and normalized data structures to assign a final workflow status:
    - 'FAILED': Critical fields are missing, empty, or structurally invalid (e.g., negative usage).
    - 'SUSPICIOUS': Highly anomalous values, long durations, or grid mismatches detected.
    - 'PENDING': Syntactically clean and ready for Analyst Review.
    """
    errors = normalized_data.get('validation_errors', [])
    raw_qty_str = normalized_data.get('raw_quantity', '0')
    
    # Check for empty or non-numeric quantity
    try:
        raw_qty = Decimal(str(raw_qty_str).replace(',', ''))
    except Exception:
        raw_qty = Decimal('0.0')

    # FAILED rules (Hard blocks - cannot proceed to audit lock)
    if raw_qty < 0:
        errors.append("Validation Error: Quantity cannot be negative.")
        return 'FAILED', errors
        
    if raw_qty == 0:
        # Check if it was explicitly parsed as 0 because of an error
        errors.append("Validation Error: Activity quantity parsed as zero. Review raw inputs.")
        return 'FAILED', errors

    # Check for empty dates
    if not normalized_data.get('parsed_date'):
        errors.append("Validation Error: Activity date is missing or invalid.")
        return 'FAILED', errors

    # Check for any validation error containing "critical" or "failed"
    for err in errors:
        err_lower = err.lower()
        if "critical" in err_lower or "missing" in err_lower:
            return 'FAILED', errors

    # SUSPICIOUS rules (Warnings - still auditable but highlighted in UI)
    suspicious_keywords = ['suspicious', 'alert', 'unrecognized', 'exceeds', 'long billing', 'defaulted']
    is_suspicious = False
    
    for err in errors:
        err_lower = err.lower()
        if any(kw in err_lower for kw in suspicious_keywords):
            is_suspicious = True
            break
            
    if is_suspicious:
        return 'SUSPICIOUS', errors

    return 'PENDING', errors
