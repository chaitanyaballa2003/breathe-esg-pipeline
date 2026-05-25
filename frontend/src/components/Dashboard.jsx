import React from 'react';
import { ShieldCheck, AlertTriangle, XCircle, Clock, Sparkles } from 'lucide-react';

export default function Dashboard({ records }) {
  // 1. Calculate Summary Analytics
  const approvedRecords = records.filter(r => r.status === 'APPROVED');
  
  const totalEmissions = records
    .filter(r => r.status !== 'REJECTED' && r.status !== 'FAILED')
    .reduce((sum, r) => sum + parseFloat(r.normalized_quantity_co2e || 0), 0);

  const scope1 = records
    .filter(r => r.scope === 'SCOPE_1' && r.status !== 'REJECTED' && r.status !== 'FAILED')
    .reduce((sum, r) => sum + parseFloat(r.normalized_quantity_co2e || 0), 0);

  const scope2 = records
    .filter(r => r.scope === 'SCOPE_2' && r.status !== 'REJECTED' && r.status !== 'FAILED')
    .reduce((sum, r) => sum + parseFloat(r.normalized_quantity_co2e || 0), 0);

  const scope3 = records
    .filter(r => r.scope === 'SCOPE_3' && r.status !== 'REJECTED' && r.status !== 'FAILED')
    .reduce((sum, r) => sum + parseFloat(r.normalized_quantity_co2e || 0), 0);

  // Status Counts
  const counts = {
    APPROVED: records.filter(r => r.status === 'APPROVED').length,
    PENDING: records.filter(r => r.status === 'PENDING').length,
    SUSPICIOUS: records.filter(r => r.status === 'SUSPICIOUS').length,
    FAILED: records.filter(r => r.status === 'FAILED').length,
  };

  // Data Quality Score (Percentage of non-failed/non-suspicious rows)
  const nonFailedCount = records.filter(r => r.status !== 'FAILED' && r.status !== 'SUSPICIOUS').length;
  const dataQualityScore = records.length > 0 
    ? Math.round((nonFailedCount / records.length) * 100) 
    : 100;

  // Monthly breakdown for SVG Trend Chart
  const getMonthlyEmissions = () => {
    const monthlyMap = {};
    
    // Sort records chronologically
    const sorted = [...records]
      .filter(r => r.status !== 'REJECTED' && r.status !== 'FAILED')
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

    sorted.forEach(r => {
      // Extract month from raw_date or created_at
      let monthStr = '2026-05';
      if (r.raw_date && r.raw_date.includes('-')) {
        const matches = r.raw_date.match(/\d{4}-\d{2}/);
        if (matches) monthStr = matches[0];
      } else {
        monthStr = new Date(r.created_at).toISOString().substring(0, 7);
      }
      
      monthlyMap[monthStr] = (monthlyMap[monthStr] || 0) + parseFloat(r.normalized_quantity_co2e || 0);
    });

    // Convert map to sorted list
    return Object.entries(monthlyMap)
      .map(([month, val]) => ({ month, val }))
      .sort((a, b) => a.month.localeCompare(b.month));
  };

  const trendData = getMonthlyEmissions();

  return (
    <div className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
      
      {/* 1. Header Banner */}
      <div className="glass-panel" style={{
        background: 'linear-gradient(135deg, rgba(99,102,241,0.15) 0%, rgba(16,185,129,0.05) 100%)',
        borderLeft: '4px solid var(--primary)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '24px 32px'
      }}>
        <div>
          <h2 style={{ fontSize: '1.75rem', marginBottom: '6px', color: '#fff', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Sparkles size={24} style={{ color: '#F59E0B' }} /> ESG Carbon Analytics Hub
          </h2>
          <p style={{ color: 'var(--text-secondary)' }}>
            Overview of tenant carbon footprint across Scope 1, 2, & 3 emissions, including data ingestion pipelines and audits.
          </p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Data Quality Score
          </div>
          <div style={{ fontSize: '2.5rem', fontWeight: 700, color: dataQualityScore > 80 ? 'var(--accent)' : 'var(--color-suspicious)', fontFamily: 'var(--font-display)' }}>
            {dataQualityScore}%
          </div>
        </div>
      </div>

      {/* 2. Top-line KPI Cards */}
      <div className="grid-container" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', justifySpaceBetween: 'space-between', gap: '15px' }}>
          <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', fontWeight: 500 }}>Total Carbon Footprint</div>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: '#fff', fontFamily: 'var(--font-display)' }}>
            {totalEmissions.toFixed(2)} <span style={{ fontSize: '1rem', color: 'var(--text-muted)' }}>tCO2e</span>
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--accent)' }}>Active normalizations applied</div>
        </div>
        
        <div className="glass-panel" style={{ borderLeft: '3px solid #818CF8' }}>
          <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', fontWeight: 500 }}>Scope 1 (Direct Fuel)</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 700, color: '#fff', fontFamily: 'var(--font-display)' }}>
            {scope1.toFixed(2)} <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>tCO2e</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '12px' }}>
            <span style={{ height: '6px', width: '6px', borderRadius: '50%', background: '#818CF8' }}></span>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>SAP ERP fuel imports</span>
          </div>
        </div>

        <div className="glass-panel" style={{ borderLeft: '3px solid #34D399' }}>
          <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', fontWeight: 500 }}>Scope 2 (Electricity)</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 700, color: '#fff', fontFamily: 'var(--font-display)' }}>
            {scope2.toFixed(2)} <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>tCO2e</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '12px' }}>
            <span style={{ height: '6px', width: '6px', borderRadius: '50%', background: '#34D399' }}></span>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Utility billing records</span>
          </div>
        </div>

        <div className="glass-panel" style={{ borderLeft: '3px solid #60A5FA' }}>
          <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', fontWeight: 500 }}>Scope 3 (Travel & Supply Chain)</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 700, color: '#fff', fontFamily: 'var(--font-display)' }}>
            {scope3.toFixed(2)} <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>tCO2e</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '12px' }}>
            <span style={{ height: '6px', width: '6px', borderRadius: '50%', background: '#60A5FA' }}></span>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Concur flight/stay integrations</span>
          </div>
        </div>
      </div>

      {/* 3. Ingestion Pipeline Metrics & Visual Charts */}
      <div className="grid-container" style={{ gridTemplateColumns: '1fr 2fr' }}>
        
        {/* Left Column: Data Ingestion Status Counters */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <h3 style={{ color: '#fff', fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
            Pipeline Health Summary
          </h3>
          
          <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
            {/* Approved Row */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ padding: '8px', borderRadius: '8px', background: 'rgba(16,185,129,0.1)' }}>
                  <ShieldCheck size={18} style={{ color: 'var(--color-approved)' }} />
                </div>
                <div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 500 }}>Approved & Locked</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Safe for auditor sign-off</div>
                </div>
              </div>
              <div style={{ fontSize: '1.35rem', fontWeight: 700, fontFamily: 'var(--font-display)', color: 'var(--color-approved)' }}>
                {counts.APPROVED}
              </div>
            </div>

            {/* Pending Row */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ padding: '8px', borderRadius: '8px', background: 'rgba(59,130,246,0.1)' }}>
                  <Clock size={18} style={{ color: 'var(--color-pending)' }} />
                </div>
                <div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 500 }}>Pending Review</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Awaiting analyst action</div>
                </div>
              </div>
              <div style={{ fontSize: '1.35rem', fontWeight: 700, fontFamily: 'var(--font-display)', color: 'var(--color-pending)' }}>
                {counts.PENDING}
              </div>
            </div>

            {/* Suspicious Row */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ padding: '8px', borderRadius: '8px', background: 'rgba(245,158,11,0.1)' }}>
                  <AlertTriangle size={18} style={{ color: 'var(--color-suspicious)' }} />
                </div>
                <div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 500 }}>Flagged Suspicious</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Exceeds normal thresholds</div>
                </div>
              </div>
              <div style={{ fontSize: '1.35rem', fontWeight: 700, fontFamily: 'var(--font-display)', color: 'var(--color-suspicious)' }}>
                {counts.SUSPICIOUS}
              </div>
            </div>

            {/* Failed Row */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ padding: '8px', borderRadius: '8px', background: 'rgba(239,68,68,0.1)' }}>
                  <XCircle size={18} style={{ color: 'var(--color-failed)' }} />
                </div>
                <div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 500 }}>Ingestion Failed</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Missing critical data elements</div>
                </div>
              </div>
              <div style={{ fontSize: '1.35rem', fontWeight: 700, fontFamily: 'var(--font-display)', color: 'var(--color-failed)' }}>
                {counts.FAILED}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Custom Interactive SVG Charts */}
        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <h3 style={{ color: '#fff', fontSize: '1.15rem' }}>Emissions Footprint Trend</h3>
          
          {trendData.length > 0 ? (
            <div style={{ position: 'relative', width: '100%', height: '240px', marginTop: '10px' }}>
              {/* Custom SVG Area Chart */}
              <svg viewBox="0 0 500 200" width="100%" height="100%" style={{ overflow: 'visible' }}>
                <defs>
                  <linearGradient id="chart-glow" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.45" />
                    <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.00" />
                  </linearGradient>
                </defs>
                
                {/* Horizontal Grid lines */}
                <line x1="0" y1="160" x2="500" y2="160" stroke="rgba(255,255,255,0.05)" />
                <line x1="0" y1="100" x2="500" y2="100" stroke="rgba(255,255,255,0.05)" />
                <line x1="0" y1="40" x2="500" y2="40" stroke="rgba(255,255,255,0.05)" />
                
                {/* Generating path for trend */}
                {(() => {
                  const maxVal = Math.max(...trendData.map(d => d.val), 10);
                  const getCoords = (idx, val) => {
                    const x = (idx / (trendData.length - 1)) * 500;
                    const y = 160 - (val / maxVal) * 130;
                    return { x, y };
                  };

                  let points = '';
                  trendData.forEach((d, idx) => {
                    const { x, y } = getCoords(idx, d.val);
                    points += `${idx === 0 ? 'M' : 'L'} ${x} ${y} `;
                  });

                  let areaPoints = points + ` L 500 160 L 0 160 Z`;
                  
                  return (
                    <>
                      {/* Area Fill */}
                      <path d={areaPoints} fill="url(#chart-glow)" />
                      {/* Line Stroke */}
                      <path d={points} fill="none" stroke="var(--primary)" strokeWidth="3" />
                      
                      {/* Dots on points */}
                      {trendData.map((d, idx) => {
                        const { x, y } = getCoords(idx, d.val);
                        return (
                          <g key={idx} className="chart-dot" style={{ transition: 'all 0.2s' }}>
                            <circle cx={x} cy={y} r="5" fill="#fff" stroke="var(--primary)" strokeWidth="2" />
                            <text x={x} y={y - 12} fill="var(--text-primary)" fontSize="10" fontWeight="600" textAnchor="middle">
                              {d.val.toFixed(0)}t
                            </text>
                            <text x={x} y="180" fill="var(--text-muted)" fontSize="9" textAnchor="middle">
                              {d.month}
                            </text>
                          </g>
                        );
                      })}
                    </>
                  );
                })()}
              </svg>
            </div>
          ) : (
            <div style={{ height: '220px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
              No normalization records available to graph. Ingest data to populate metrics!
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
