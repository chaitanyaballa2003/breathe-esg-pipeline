import React, { useState, useEffect } from 'react';
import { LayoutDashboard, Database, ClipboardList, RefreshCw, Shield } from 'lucide-react';
import Dashboard from './components/Dashboard';
import IngestionPortal from './components/IngestionPortal';
import ReviewConsole from './components/ReviewConsole';

const BACKEND_URL = window.location.origin.includes('localhost') || window.location.origin.includes('127.0.0.1') ? 'http://127.0.0.1:8000' : window.location.origin;

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [organization, setOrganization] = useState(null);
  const [sources, setSources] = useState([]);
  const [records, setRecords] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const fetchEsgData = async (silent = false) => {
    if (!silent) setIsLoading(true);
    else setIsRefreshing(true);
    
    try {
      // 1. Fetch Organizations
      const orgsRes = await fetch(`${BACKEND_URL}/api/organizations/`);
      const orgsData = await orgsRes.json();
      
      if (orgsData.length > 0) {
        const defaultOrg = orgsData[0];
        setOrganization(defaultOrg);

        // 2. Fetch Data Sources for Org
        const srcRes = await fetch(`${BACKEND_URL}/api/data-sources/?organization=${defaultOrg.id}`);
        const srcData = await srcRes.json();
        setSources(srcData);

        // 3. Fetch Activity Data for Org
        const recRes = await fetch(`${BACKEND_URL}/api/activity-data/?organization=${defaultOrg.id}`);
        const recData = await recRes.json();
        setRecords(recData);
      }
    } catch (err) {
      console.error('Failed to connect to Breathe ESG backend: ', err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchEsgData();
  }, []);

  const handleRecordUpdated = (updatedRecord) => {
    setRecords(prev => prev.map(rec => rec.id === updatedRecord.id ? updatedRecord : rec));
  };

  const handleIngestionSuccess = () => {
    fetchEsgData(true);
  };

  if (isLoading) {
    return (
      <div className="flex-center" style={{ height: '100vh', flexDirection: 'column', gap: '15px' }}>
        <RefreshCw className="animate-spin" style={{ color: 'var(--primary)', width: '40px', height: '40px' }} />
        <div style={{ color: 'var(--text-secondary)', fontWeight: 500, fontSize: '1.05rem', fontFamily: 'var(--font-display)' }}>
          Loading Breathe ESG Pipeline...
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      
      {/* Navbar Banner */}
      <header className="glass-panel" style={{
        borderRadius: 0,
        borderWidth: '0 0 1px 0',
        padding: '16px 40px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        position: 'sticky',
        top: 0,
        zIndex: 99
      }}>
        
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div className="flex-center" style={{
            height: '38px',
            width: '38px',
            borderRadius: '10px',
            background: 'linear-gradient(135deg, var(--primary) 0%, var(--accent) 100%)',
            boxShadow: '0 0 15px rgba(99, 102, 241, 0.4)',
            color: '#fff'
          }}>
            <Shield size={20} />
          </div>
          <div>
            <h1 style={{ fontSize: '1.35rem', color: '#fff', letterSpacing: '-0.03em' }}>
              Breathe<span style={{ color: 'var(--accent)' }}>ESG</span>
            </h1>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginTop: '-2px' }}>
              Carbon Pipeline Audit
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav style={{ display: 'flex', gap: '10px' }}>
          <button
            onClick={() => setActiveTab('dashboard')}
            className={activeTab === 'dashboard' ? 'btn-primary' : 'btn-secondary'}
            style={{ padding: '8px 16px', fontSize: '0.88rem' }}
          >
            <LayoutDashboard size={16} /> Dashboard
          </button>
          
          <button
            onClick={() => setActiveTab('ingestion')}
            className={activeTab === 'ingestion' ? 'btn-primary' : 'btn-secondary'}
            style={{ padding: '8px 16px', fontSize: '0.88rem' }}
          >
            <Database size={16} /> Ingestion Portal
          </button>
          
          <button
            onClick={() => setActiveTab('review')}
            className={activeTab === 'review' ? 'btn-primary' : 'btn-secondary'}
            style={{ padding: '8px 16px', fontSize: '0.88rem' }}
          >
            <ClipboardList size={16} /> Analyst Review Console
          </button>
        </nav>

        {/* Tenant Picker & Refresh Indicators */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Tenant Organization</div>
            <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#fff' }}>
              {organization ? organization.name : 'Unknown Tenant'}
            </div>
          </div>
          
          <button 
            onClick={() => fetchEsgData(true)} 
            className="btn-secondary" 
            disabled={isRefreshing}
            style={{ padding: '8px', borderRadius: '8px' }}
            title="Refresh Pipeline Data"
          >
            <RefreshCw className={isRefreshing ? 'animate-spin' : ''} size={16} />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <main style={{ flex: 1, padding: '40px', maxWidth: '1440px', width: '100%', margin: '0 auto' }}>
        {activeTab === 'dashboard' && <Dashboard records={records} />}
        
        {activeTab === 'ingestion' && (
          <IngestionPortal 
            organization={organization}
            sources={sources}
            onIngestionSuccess={handleIngestionSuccess}
            backendUrl={BACKEND_URL}
          />
        )}
        
        {activeTab === 'review' && (
          <ReviewConsole 
            records={records}
            onRecordUpdated={handleRecordUpdated}
            backendUrl={BACKEND_URL}
          />
        )}
      </main>

      {/* Spin Animation Utility */}
      <style>{`
        .animate-spin {
          animation: spin 1s linear infinite;
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>

    </div>
  );
}
