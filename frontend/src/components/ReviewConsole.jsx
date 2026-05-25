import React, { useState } from 'react';
import { 
  CheckCircle, XCircle, AlertTriangle, Eye, ArrowUpDown, Filter, 
  Lock, Edit3, ArrowRight, ShieldCheck, CornerDownRight, RefreshCw
} from 'lucide-react';

export default function ReviewConsole({ records, onRecordUpdated, backendUrl }) {
  // Filters state
  const [statusFilter, setStatusFilter] = useState('');
  const [scopeFilter, setScopeFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  
  // Modal state
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [overrideQty, setOverrideQty] = useState('');
  const [overrideUnit, setOverrideUnit] = useState('');
  const [overrideDate, setOverrideDate] = useState('');
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);

  // 1. Process and Filter Records
  const filteredRecords = records.filter(r => {
    if (statusFilter && r.status !== statusFilter) return false;
    if (scopeFilter && r.scope !== scopeFilter) return false;
    if (sourceFilter && r.data_source_detail?.source_type !== sourceFilter) return false;
    return true;
  });

  const getStatusBadgeClass = (status) => {
    switch (status) {
      case 'APPROVED': return { color: 'var(--color-approved)', bg: 'var(--bg-approved)', icon: <ShieldCheck size={14} /> };
      case 'PENDING': return { color: 'var(--color-pending)', bg: 'var(--bg-pending)', icon: <CheckCircle size={14} /> };
      case 'SUSPICIOUS': return { color: 'var(--color-suspicious)', bg: 'var(--bg-suspicious)', icon: <AlertTriangle size={14} /> };
      case 'FAILED': return { color: 'var(--color-failed)', bg: 'var(--bg-failed)', icon: <XCircle size={14} /> };
      default: return { color: 'var(--text-secondary)', bg: 'rgba(255,255,255,0.05)', icon: null };
    }
  };

  const getScopeBadge = (scope) => {
    switch (scope) {
      case 'SCOPE_1': return <span style={{ padding: '4px 8px', borderRadius: '4px', fontSize: '0.72rem', background: '#818CF8', color: '#fff', fontWeight: 600 }}>Scope 1</span>;
      case 'SCOPE_2': return <span style={{ padding: '4px 8px', borderRadius: '4px', fontSize: '0.72rem', background: '#34D399', color: '#fff', fontWeight: 600 }}>Scope 2</span>;
      case 'SCOPE_3': return <span style={{ padding: '4px 8px', borderRadius: '4px', fontSize: '0.72rem', background: '#60A5FA', color: '#fff', fontWeight: 600 }}>Scope 3</span>;
      default: return null;
    }
  };

  const handleOpenReview = (record) => {
    setSelectedRecord(record);
    setOverrideQty(record.raw_quantity || '');
    setOverrideUnit(record.raw_unit || '');
    setOverrideDate(record.raw_date || '');
    setIsEditing(false);
  };

  const handleCloseReview = () => {
    setSelectedRecord(null);
    setIsEditing(false);
  };

  // 2. Override & Recalculate
  const handleUpdateOverride = async (e) => {
    e.preventDefault();
    if (!selectedRecord) return;
    setIsSubmittingAction(true);

    try {
      const response = await fetch(`${backendUrl}/api/activity-data/${selectedRecord.id}/update_override/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          raw_quantity: overrideQty,
          raw_unit: overrideUnit,
          raw_date: overrideDate
        })
      });

      if (response.ok) {
        const updated = await response.json();
        setSelectedRecord(updated);
        onRecordUpdated(updated);
        setIsEditing(false);
      } else {
        alert('Failed to override record. Verify input format.');
      }
    } catch (err) {
      alert('Network error during override submission.');
    } finally {
      setIsSubmittingAction(false);
    }
  };

  // 3. Approve Record
  const handleApprove = async () => {
    if (!selectedRecord) return;
    setIsSubmittingAction(true);

    try {
      const response = await fetch(`${backendUrl}/api/activity-data/${selectedRecord.id}/approve/`, {
        method: 'POST'
      });

      if (response.ok) {
        const updated = await response.json();
        setSelectedRecord(updated);
        onRecordUpdated(updated);
      } else {
        const data = await response.json();
        alert(data.detail || 'Approval failed.');
      }
    } catch (err) {
      alert('Network error during approval.');
    } finally {
      setIsSubmittingAction(false);
    }
  };

  // 4. Reject Record
  const handleReject = async () => {
    if (!selectedRecord) return;
    setIsSubmittingAction(true);

    try {
      const response = await fetch(`${backendUrl}/api/activity-data/${selectedRecord.id}/reject/`, {
        method: 'POST'
      });

      if (response.ok) {
        const updated = await response.json();
        setSelectedRecord(updated);
        onRecordUpdated(updated);
      } else {
        alert('Rejection failed.');
      }
    } catch (err) {
      alert('Network error during rejection.');
    } finally {
      setIsSubmittingAction(false);
    }
  };

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      {/* Filters Toolbar */}
      <div className="glass-panel" style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '15px',
        padding: '16px 24px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)' }}>
          <Filter size={18} />
          <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>Active Filters:</span>
        </div>
        
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '15px' }}>
          {/* Source Type Filter */}
          <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} style={{ padding: '6px 12px', fontSize: '0.85rem' }}>
            <option value="">All Source Types</option>
            <option value="SAP">SAP Procurement</option>
            <option value="UTILITY">Utility Bills</option>
            <option value="TRAVEL">Concur Travel</option>
          </select>

          {/* Scope Filter */}
          <select value={scopeFilter} onChange={(e) => setScopeFilter(e.target.value)} style={{ padding: '6px 12px', fontSize: '0.85rem' }}>
            <option value="">All Scopes</option>
            <option value="SCOPE_1">Scope 1 - Direct</option>
            <option value="SCOPE_2">Scope 2 - Indirect</option>
            <option value="SCOPE_3">Scope 3 - Travel</option>
          </select>

          {/* Status Filter */}
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ padding: '6px 12px', fontSize: '0.85rem' }}>
            <option value="">All Pipeline Statuses</option>
            <option value="PENDING">Pending Review</option>
            <option value="APPROVED">Approved & Locked</option>
            <option value="SUSPICIOUS">Flagged Suspicious</option>
            <option value="FAILED">Failed</option>
          </select>
        </div>
      </div>

      {/* Main Tabular Console */}
      <div className="glass-panel" style={{ padding: 0, overflow: 'hidden' }}>
        {filteredRecords.length > 0 ? (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                <tr style={{ background: 'rgba(255,255,255,0.02)', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                  <th style={{ padding: '16px 20px', fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Scope</th>
                  <th style={{ padding: '16px', fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Source Connection</th>
                  <th style={{ padding: '16px', fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Category</th>
                  <th style={{ padding: '16px', fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Facility / Reference</th>
                  <th style={{ padding: '16px', fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Activity Date</th>
                  <th style={{ padding: '16px', fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Raw Quantity</th>
                  <th style={{ padding: '16px', fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Normalized Emissions</th>
                  <th style={{ padding: '16px', fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Pipeline Status</th>
                  <th style={{ padding: '16px 20px', fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 600, textAlign: 'center' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredRecords.map(r => {
                  const badge = getStatusBadgeClass(r.status);
                  
                  // Compute simple facility extraction depending on source type
                  let facilityDesc = r.raw_payload?.WERKS ? `Plant ${r.raw_payload.WERKS}` : 'Corporate';
                  if (r.data_source_detail?.source_type === 'UTILITY') {
                    facilityDesc = `Account: ${r.raw_payload?.['Account Number'] || 'Utility'}`;
                  } else if (r.data_source_detail?.source_type === 'TRAVEL') {
                    facilityDesc = r.raw_payload?.Origin ? `${r.raw_payload.Origin} -> ${r.raw_payload.Destination}` : 'Business Travel';
                  }

                  return (
                    <tr key={r.id} className="review-row" style={{ 
                      borderBottom: '1px solid rgba(255,255,255,0.05)',
                      transition: 'background-color 0.2s'
                    }}>
                      <td style={{ padding: '14px 20px' }}>{getScopeBadge(r.scope)}</td>
                      <td style={{ padding: '14px', fontSize: '0.88rem', fontWeight: 500, color: '#fff' }}>{r.data_source_detail?.name || 'Local Upload'}</td>
                      <td style={{ padding: '14px', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>{r.category}</td>
                      <td style={{ padding: '14px', fontSize: '0.88rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{facilityDesc}</td>
                      <td style={{ padding: '14px', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>{r.raw_date}</td>
                      <td style={{ padding: '14px', fontSize: '0.88rem', color: '#fff', whiteSpace: 'nowrap' }}>{r.raw_quantity} {r.raw_unit}</td>
                      <td style={{ padding: '14px', fontSize: '0.92rem', fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
                        {r.status === 'FAILED' ? 'N/A' : `${parseFloat(r.normalized_quantity_co2e).toFixed(3)} tCO2e`}
                      </td>
                      <td style={{ padding: '14px' }}>
                        <span style={{ 
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '4px 10px',
                          borderRadius: '12px',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          color: badge.color,
                          background: badge.bg
                        }}>
                          {badge.icon} {r.status}
                        </span>
                      </td>
                      <td style={{ padding: '14px 20px', textAlign: 'center' }}>
                        <button 
                          onClick={() => handleOpenReview(r)}
                          className="btn-secondary" 
                          style={{ padding: '6px 12px', fontSize: '0.8rem', display: 'inline-flex', gap: '6px' }}
                        >
                          <Eye size={14} /> Audit
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ padding: '50px', textAlign: 'center', color: 'var(--text-secondary)' }}>
            No records matched the active filter selection.
          </div>
        )}
      </div>

      {/* --- Audit & Review Slide-Over Modal --- */}
      {selectedRecord && (
        <div style={{
          position: 'fixed',
          top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.7)',
          zIndex: 1000,
          display: 'flex',
          justifyContent: 'flex-end',
          backdropFilter: 'blur(4px)'
        }}>
          
          <div className="glass-panel" style={{
            width: '100%',
            maxWidth: '650px',
            height: '100%',
            borderRadius: 0,
            borderLeft: '1px solid var(--border-color)',
            overflowY: 'auto',
            padding: '30px',
            display: 'flex',
            flexDirection: 'column',
            gap: '24px',
            animation: 'slideIn 0.3s ease-out'
          }}>
            
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  Auditing Record ID: {selectedRecord.id.substring(0, 8)}...
                </span>
                <h3 style={{ fontSize: '1.4rem', color: '#fff', marginTop: '4px' }}>
                  {selectedRecord.category}
                </h3>
              </div>
              <button 
                onClick={handleCloseReview}
                style={{ background: 'rgba(255,255,255,0.05)', color: '#fff', padding: '6px 12px', fontSize: '0.88rem' }}
              >
                Close
              </button>
            </div>

            {/* Locked Notification */}
            {selectedRecord.is_locked && (
              <div style={{
                background: 'rgba(16,185,129,0.08)',
                border: '1px solid rgba(16,185,129,0.2)',
                borderRadius: '8px',
                padding: '14px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                color: 'var(--color-approved)',
                fontSize: '0.85rem'
              }}>
                <Lock size={16} />
                <span>Locked for Auditing. Approved by <strong>{selectedRecord.approved_by_detail?.email || 'System'}</strong> on {new Date(selectedRecord.approved_at).toLocaleDateString()}.</span>
              </div>
            )}

            {/* Validation Warnings */}
            {selectedRecord.validation_errors && selectedRecord.validation_errors.length > 0 && (
              <div style={{
                background: selectedRecord.status === 'FAILED' ? 'rgba(239,68,68,0.08)' : 'rgba(245,158,11,0.08)',
                borderLeft: `3px solid ${selectedRecord.status === 'FAILED' ? 'var(--color-failed)' : 'var(--color-suspicious)'}`,
                borderRadius: '6px',
                padding: '14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px'
              }}>
                <div style={{ fontWeight: 600, fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '6px', color: selectedRecord.status === 'FAILED' ? 'var(--color-failed)' : 'var(--color-suspicious)' }}>
                  <AlertTriangle size={15} /> Pipeline Validation Alerts:
                </div>
                <ul style={{ paddingLeft: '16px', fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  {selectedRecord.validation_errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Side-by-Side Review Panels */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
              
              {/* Left Column: Raw Data Structure */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Ingested Raw Payload</div>
                <div style={{ 
                  background: '#040711',
                  border: '1px solid rgba(255,255,255,0.05)',
                  borderRadius: '8px',
                  padding: '16px',
                  fontFamily: 'monospace',
                  fontSize: '0.78rem',
                  color: '#34D399',
                  overflowX: 'auto',
                  maxHeight: '180px',
                  whiteSpace: 'pre-wrap'
                }}>
                  {JSON.stringify(selectedRecord.raw_payload, null, 2)}
                </div>
              </div>

              {/* Right Column: Normalization Calculations */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Standardized Calculations</div>
                
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '6px' }}>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Carbon Score:</span>
                    <span style={{ fontSize: '0.9rem', fontWeight: 700, color: '#fff' }}>
                      {selectedRecord.status === 'FAILED' ? 'Calculation Failed' : `${parseFloat(selectedRecord.normalized_quantity_co2e).toFixed(4)} tCO2e`}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '6px' }}>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Emission Factor:</span>
                    <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{selectedRecord.emission_factor_used}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '6px' }}>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Activity Input:</span>
                    <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{selectedRecord.raw_quantity} {selectedRecord.raw_unit}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '6px' }}>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Connection:</span>
                    <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{selectedRecord.data_source_detail?.source_type_display}</span>
                  </div>
                </div>
              </div>

            </div>

            {/* Analyst Intervention & Override form */}
            {!selectedRecord.is_locked && (
              <div className="glass-panel" style={{ background: 'rgba(255,255,255,0.01)', display: 'flex', flexDirection: 'column', gap: '15px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h4 style={{ fontSize: '1rem', color: '#fff', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Edit3 size={15} style={{ color: 'var(--primary)' }} /> Analyst Overrides & Correction
                  </h4>
                  <button 
                    onClick={() => setIsEditing(!isEditing)}
                    className="btn-secondary"
                    style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                  >
                    {isEditing ? 'Cancel Edit' : 'Edit Input Values'}
                  </button>
                </div>

                {isEditing ? (
                  <form onSubmit={handleUpdateOverride} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Corrected Qty</label>
                      <input 
                        type="text" 
                        value={overrideQty} 
                        onChange={(e) => setOverrideQty(e.target.value)}
                        required
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                        {selectedRecord.scope === 'SCOPE_3' ? 'Cabin Class (e.g. Business)' : 'Unit Measure'}
                      </label>
                      <input 
                        type="text" 
                        value={overrideUnit} 
                        onChange={(e) => setOverrideUnit(e.target.value)}
                        required
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', gridColumn: 'span 2' }}>
                      <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Reference Date / Billing Period</label>
                      <input 
                        type="text" 
                        value={overrideDate} 
                        onChange={(e) => setOverrideDate(e.target.value)}
                        required
                      />
                    </div>
                    <button 
                      type="submit" 
                      className="btn-primary" 
                      disabled={isSubmittingAction}
                      style={{ gridColumn: 'span 2', justifyContent: 'center' }}
                    >
                      {isSubmittingAction ? <RefreshCw className="animate-spin" size={15} /> : 'Recalculate & Save to Audit'}
                    </button>
                  </form>
                ) : (
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                    If raw invoice uploads are scanned/parsed with minor typos, you can override quantities or date ranges directly. Recalculation runs instantly.
                  </p>
                )}
              </div>
            )}

            {/* Workflow Action Panel */}
            {!selectedRecord.is_locked && (
              <div style={{ display: 'flex', gap: '15px', marginTop: '10px' }}>
                <button
                  onClick={handleApprove}
                  className="btn-primary"
                  disabled={selectedRecord.status === 'FAILED' || isSubmittingAction}
                  style={{ flex: 2, justifyContent: 'center', background: 'var(--accent)', boxShadow: '0 4px 14px rgba(16,185,129,0.3)' }}
                >
                  Approve & Lock for Audit
                </button>
                <button
                  onClick={handleReject}
                  className="btn-secondary"
                  disabled={isSubmittingAction}
                  style={{ flex: 1, justifyContent: 'center', color: 'var(--color-failed)', border: '1px solid rgba(239,68,68,0.2)' }}
                >
                  Reject Row
                </button>
              </div>
            )}

            {/* --- Audit Trail Timeline --- */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '10px' }}>
              <h4 style={{ fontSize: '1rem', color: '#fff' }}>Audit Trail History</h4>
              
              {selectedRecord.audit_trail && selectedRecord.audit_trail.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', borderLeft: '2px solid rgba(255,255,255,0.06)', paddingLeft: '20px', marginLeft: '8px' }}>
                  {selectedRecord.audit_trail.map(log => {
                    let actionText = '';
                    let actionColor = 'var(--text-primary)';
                    
                    if (log.action === 'CREATE') {
                      actionText = 'Row Ingested & Verified';
                    } else if (log.action === 'UPDATE') {
                      actionText = 'Manual Audit Correction';
                      actionColor = 'var(--color-suspicious)';
                    } else if (log.action === 'APPROVE') {
                      actionText = 'Audited & Locked';
                      actionColor = 'var(--color-approved)';
                    } else if (log.action === 'REJECT') {
                      actionText = 'Rejected by Audit';
                      actionColor = 'var(--color-failed)';
                    }

                    return (
                      <div key={log.id} style={{ position: 'relative' }}>
                        {/* Bullet Circle on Line */}
                        <div style={{
                          position: 'absolute',
                          left: '-27px',
                          top: '4px',
                          height: '12px',
                          width: '12px',
                          borderRadius: '50%',
                          background: actionColor,
                          boxShadow: `0 0 8px ${actionColor}`
                        }}></div>
                        
                        <div style={{ fontSize: '0.88rem', fontWeight: 600, color: actionColor }}>{actionText}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          by {log.user_detail?.email || 'analyst@breatheesg.com'} on {new Date(log.timestamp).toLocaleString()}
                        </div>
                        
                        {/* Override detail changes */}
                        {log.action === 'UPDATE' && log.old_values && (
                          <div style={{ 
                            marginTop: '8px',
                            background: 'rgba(255,255,255,0.02)',
                            borderRadius: '6px',
                            padding: '8px 12px',
                            fontSize: '0.75rem',
                            color: 'var(--text-secondary)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '4px'
                          }}>
                            <div>
                              <span style={{ color: 'var(--text-muted)' }}>Qty: </span> 
                              <span style={{ textDecoration: 'line-through' }}>{log.old_values.raw_quantity} {log.old_values.raw_unit}</span>
                              <ArrowRight size={12} style={{ margin: '0 6px', verticalAlign: 'middle' }} />
                              <strong style={{ color: '#fff' }}>{log.new_values.raw_quantity} {log.new_values.raw_unit}</strong>
                            </div>
                            <div>
                              <span style={{ color: 'var(--text-muted)' }}>Emissions: </span> 
                              <span>{parseFloat(log.old_values.normalized_quantity_co2e).toFixed(3)}t</span>
                              <ArrowRight size={12} style={{ margin: '0 6px', verticalAlign: 'middle' }} />
                              <strong style={{ color: 'var(--color-approved)' }}>{parseFloat(log.new_values.normalized_quantity_co2e).toFixed(3)} tCO2e</strong>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  No audit operations registered for this row.
                </div>
              )}
            </div>

          </div>
        </div>
      )}

      {/* Slide-over CSS Animation */}
      <style>{`
        @keyframes slideIn {
          from { transform: translateX(100%); }
          to { transform: translateX(0); }
        }
        .review-row:hover {
          background-color: rgba(255, 255, 255, 0.02) !important;
        }
      `}</style>
      
    </div>
  );
}
