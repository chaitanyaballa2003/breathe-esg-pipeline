import React, { useState } from 'react';
import { Upload, RefreshCw, CheckCircle, Database, HelpCircle, Download } from 'lucide-react';

export default function IngestionPortal({ organization, sources, onIngestionSuccess, backendUrl }) {
  const [selectedSourceId, setSelectedSourceId] = useState('');
  const [file, setFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState(null);
  const [isSyncing, setIsSyncing] = useState(false);

  const selectedSource = sources.find(s => s.id === selectedSourceId);

  // CSV Templates for users to copy
  const sapTemplate = `MBLNR,BUDAT,MATNR,MENGE,MEINS,WERKS,MAKTX,DMBTR
5001048001,2026-05-10,MAT-D100,2500,L,1000,DIESEL FUEL FOR FLEET,3750.00
5001048002,15.05.2026,MAT-H200,800,L,2000,Heizöl Extra Leicht,1200.00`;

  const utilityTemplate = `Account Number,Meter Number,Service Start Date,Service End Date,Usage (kWh),Zip Code,Tariff Code
98401275-1,METER-99120,2026-04-12,2026-05-11,28500,94103,E-19
98401275-2,METER-99121,2026-03-01,2026-04-20,15000,75001,ERCOT-COMM`;

  const handleDownloadTemplate = (type) => {
    const content = type === 'sap' ? sapTemplate : utilityTemplate;
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `${type}_template.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
      setUploadMessage(null);
    }
  };

  const handleFileUpload = async (e) => {
    e.preventDefault();
    if (!file || !selectedSourceId) return;

    setIsUploading(true);
    setUploadMessage(null);

    const formData = new FormData();
    formData.append('file', file);
    formData.append('data_source', selectedSourceId);
    formData.append('organization', organization.id);

    try {
      const response = await fetch(`${backendUrl}/api/activity-data/ingest_file/`, {
        method: 'POST',
        body: formData,
      });

      const data = await response.json();
      
      if (response.ok) {
        setUploadMessage({
          type: 'success',
          text: `Success! Ingested ${data.total_ingested} records. Failed rows: ${data.total_failed}.`
        });
        setFile(null);
        // Clear file input
        const fileInput = document.getElementById('esg-csv-file');
        if (fileInput) fileInput.value = '';
        onIngestionSuccess();
      } else {
        setUploadMessage({
          type: 'error',
          text: data.detail || 'Incomplete upload. Please check your CSV format.'
        });
      }
    } catch (err) {
      setUploadMessage({
        type: 'error',
        text: 'Failed to connect to ingestion server.'
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleConcurSync = async () => {
    const travelSource = sources.find(s => s.source_type === 'TRAVEL');
    if (!travelSource) {
      setUploadMessage({
        type: 'error',
        text: 'No active Concur Travel data source registered. Please add one first.'
      });
      return;
    }

    setIsSyncing(true);
    setUploadMessage(null);

    try {
      const response = await fetch(`${backendUrl}/api/activity-data/sync_travel_mock/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data_source: travelSource.id,
          organization: organization.id
        })
      });

      const data = await response.json();

      if (response.ok) {
        setUploadMessage({
          type: 'success',
          text: `Corporate Travel Sync complete! Pulled ${data.total_synced} travel bookings from Concur API (JFK, LAX, Hotel Stay).`
        });
        onIngestionSuccess();
      } else {
        setUploadMessage({
          type: 'error',
          text: data.detail || 'Failed to sync with Concur Travel API.'
        });
      }
    } catch (err) {
      setUploadMessage({
        type: 'error',
        text: 'Connection error during Concur API sync.'
      });
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <div className="animate-fade-in grid-container" style={{ gridTemplateColumns: '1fr 1fr', gap: '30px' }}>
      
      {/* Left Column: File Uploader */}
      <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <h3 style={{ color: '#fff', fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Database size={20} style={{ color: 'var(--primary)' }} /> Flat-File Ingestion Pipeline
        </h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
          Upload standardized SAP material doc logs or electricity utility invoice CSV exports to run validation rules and normalize quantities.
        </p>

        <form onSubmit={handleFileUpload} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* Select Source */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label style={{ fontSize: '0.88rem', fontWeight: 500, color: 'var(--text-secondary)' }}>Select Active Data Source</label>
            <select
              value={selectedSourceId}
              onChange={(e) => {
                setSelectedSourceId(e.target.value);
                setUploadMessage(null);
              }}
              style={{ width: '100%' }}
              required
            >
              <option value="">-- Choose Data Connection --</option>
              {sources
                .filter(s => s.source_type !== 'TRAVEL')
                .map(s => (
                  <option key={s.id} value={s.id}>{s.name} ({s.source_type})</option>
                ))}
            </select>
          </div>

          {/* Guidelines */}
          {selectedSource && (
            <div style={{
              background: 'rgba(255,255,255,0.03)',
              border: '1px solid rgba(255,255,255,0.05)',
              borderRadius: '8px',
              padding: '14px',
              fontSize: '0.8rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px'
            }}>
              <div style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                {selectedSource.source_type === 'SAP' ? 'SAP Procurement File Requirements:' : 'Utility Bill Requirements:'}
              </div>
              <ul style={{ paddingLeft: '16px', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {selectedSource.source_type === 'SAP' ? (
                  <>
                    <li>Supports German/Technical headers (`Materialbeleg`, `Menge`, `Einheit`).</li>
                    <li>Quantities mapped to Scope 1 factors automatically.</li>
                    <li>Matches Plant (WERKS) codes (e.g. 1000) to facility branches.</li>
                  </>
                ) : (
                  <>
                    <li>Requires billing dates (`Service Start Date`, `Service End Date`).</li>
                    <li>Performs proportional calendar splits across months.</li>
                    <li>Uses ZIP code to determine local electric grid factors.</li>
                  </>
                )}
              </ul>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => handleDownloadTemplate(selectedSource.source_type.toLowerCase())}
                style={{ alignSelf: 'flex-start', padding: '6px 12px', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <Download size={14} /> Download Template
              </button>
            </div>
          )}

          {/* File Picker */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <label style={{ fontSize: '0.88rem', fontWeight: 500, color: 'var(--text-secondary)' }}>Upload CSV File</label>
            <div style={{
              border: '2px dashed rgba(255,255,255,0.12)',
              borderRadius: '10px',
              padding: '24px',
              textAlign: 'center',
              cursor: 'pointer',
              background: 'rgba(0,0,0,0.15)',
              transition: 'border-color 0.2s',
              position: 'relative'
            }}
            onDragOver={(e) => { e.preventDefault(); }}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                setFile(e.dataTransfer.files[0]);
              }
            }}>
              <input
                type="file"
                id="esg-csv-file"
                accept=".csv"
                onChange={handleFileChange}
                style={{
                  position: 'absolute',
                  top: 0, left: 0, width: '100%', height: '100%',
                  opacity: 0, cursor: 'pointer'
                }}
              />
              <Upload size={32} style={{ color: 'var(--text-secondary)', marginBottom: '8px' }} />
              <div style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-primary)' }}>
                {file ? file.name : "Drag & Drop CSV file here, or click to browse"}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                Files must be in CSV format and match data source criteria
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="btn-primary"
            disabled={!file || !selectedSourceId || isUploading}
            style={{ width: '100%', justifyContent: 'center' }}
          >
            {isUploading ? <RefreshCw className="animate-spin" size={18} /> : 'Process & Ingest ESG Data'}
          </button>
        </form>
      </div>

      {/* Right Column: API Integrations & Log alerts */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        
        {/* API Sync card */}
        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <h3 style={{ color: '#fff', fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Database size={20} style={{ color: 'var(--accent)' }} /> Enterprise API Integrations
          </h3>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Breathe ESG supports automated API syncs for corporate travel bookings (Concur & Navan). Distance formulas and ticket class emission factor audits are run on sync.
          </p>

          <div style={{
            background: 'rgba(16,185,129,0.06)',
            border: '1px solid rgba(16,185,129,0.15)',
            borderRadius: '8px',
            padding: '16px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '12px'
          }}>
            <HelpCircle size={20} style={{ color: 'var(--accent)', flexShrink: 0, marginTop: '2px' }} />
            <div>
              <div style={{ fontWeight: 600, color: '#fff', fontSize: '0.9rem', marginBottom: '4px' }}>
                Concur & Navan Calculations:
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                Calculates **Great Circle Distances** using airport IATA codes (e.g. JFK to LAX) if trip distance is omitted. Automatically applies cabin class weighting factors (e.g. Business class ticket = 2.9x emissions relative to economy space).
              </div>
            </div>
          </div>

          <button
            onClick={handleConcurSync}
            className="btn-primary"
            disabled={isSyncing}
            style={{
              background: 'linear-gradient(135deg, hsl(244,97%,66%) 0%, hsl(160,84%,39%) 100%)',
              justifyContent: 'center',
              marginTop: '10px'
            }}
          >
            {isSyncing ? <RefreshCw className="animate-spin" size={18} /> : 'Sync Concur Corporate Travel API'}
          </button>
        </div>

        {/* Feedback message banner */}
        {uploadMessage && (
          <div className="glass-panel" style={{
            borderLeft: `4px solid ${uploadMessage.type === 'success' ? 'var(--accent)' : 'var(--color-failed)'}`,
            background: uploadMessage.type === 'success' ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
            padding: '16px 20px',
            display: 'flex',
            alignItems: 'center',
            gap: '12px'
          }}>
            {uploadMessage.type === 'success' ? (
              <CheckCircle size={20} style={{ color: 'var(--accent)' }} />
            ) : (
              <CheckCircle size={20} style={{ color: 'var(--color-failed)' }} />
            )}
            <div style={{ fontSize: '0.9rem', fontWeight: 500 }}>{uploadMessage.text}</div>
          </div>
        )}
      </div>

    </div>
  );
}
