import React, { useState, useEffect } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip
} from 'recharts';

/**
 * AnalyticsTab Component
 * Displays aggregated metrics in interactive cards.
 * Clicking a card expands a detailed chart or table panel.
 * Displays formatted Indian phones and customer names.
 * 
 * @param {Object} props
 * @param {string} props.merchantId - The unique ID of the merchant (shop)
 */
export default function AnalyticsTab({ merchantId }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  // State management to track active expanded card ('STAMPS', 'REWARDS', or 'CUSTOMERS')
  const [activeView, setActiveView] = useState(null);

  useEffect(() => {
    if (!merchantId) return;

    async function fetchAnalytics() {
      try {
        setLoading(true);
        setError(null);

        const token = localStorage.getItem('shop_token');
        const response = await fetch(`/api/analytics/${merchantId}`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        });

        const json = await response.json();

        if (!response.ok) {
          throw new Error(json.message || 'Failed to load analytics data.');
        }

        setData(json);
      } catch (err) {
        console.error('Error fetching analytics:', err);
        setError(err.message || 'Network error occurred while fetching metrics.');
      } finally {
        setLoading(false);
      }
    }

    fetchAnalytics();
  }, [merchantId]);

  /**
   * Helper function to format 10-digit Indian phone numbers
   * Outputs standard: +91 XXXXX XXXXX format
   */
  const formatIndianPhone = (phone) => {
    if (!phone) return 'Unknown';
    // Clean non-digits
    let cleaned = ('' + phone).replace(/\D/g, '');

    // Strip 91 prefix if it exists as country code
    if (cleaned.length === 12 && cleaned.startsWith('91')) {
      cleaned = cleaned.slice(2);
    }

    // Format if matches 10 digits
    if (cleaned.length === 10) {
      return `+91 ${cleaned.slice(0, 5)} ${cleaned.slice(5)}`;
    }
    
    return phone;
  };

  if (loading) {
    return (
      <div style={styles.stateContainer}>
        <div style={styles.spinner}></div>
        <p style={styles.stateText}>Loading interactive analytics dashboard...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div style={styles.stateContainer}>
        <div style={styles.errorIcon}>⚠️</div>
        <p style={styles.stateText}>{error}</p>
      </div>
    );
  }

  const { summary, details } = data || {
    summary: {
      total_stamps_issued: 0,
      rewards_redeemed: 0,
      new_customers: 0,
      returning_customers: 0,
      repeat_customer_rate: 0
    },
    details: {
      stampsTimeline: [],
      recentRewards: [],
      topCustomers: []
    }
  };

  const totalCustomers = summary.new_customers + summary.returning_customers;
  const newPercent = totalCustomers > 0 ? ((summary.new_customers / totalCustomers) * 100).toFixed(0) : 0;
  const returningPercent = totalCustomers > 0 ? ((summary.returning_customers / totalCustomers) * 100).toFixed(0) : 0;

  const formatDate = (isoString) => {
    if (!isoString) return 'N/A';
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    } catch (e) {
      return isoString;
    }
  };

  const formatTime = (isoString) => {
    if (!isoString) return 'N/A';
    try {
      const d = new Date(isoString);
      return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) + ' - ' + d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    } catch (e) {
      return isoString;
    }
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <h2 style={styles.title}>Analytics & Customer Retention</h2>
        <p style={styles.subtitle}>Click on any card to display visual history graphs and customer directories below.</p>
      </div>

      <div style={styles.grid}>
        {/* Card 1: Total Stamps Issued */}
        <div 
          style={{ 
            ...styles.card, 
            ...(activeView === 'STAMPS' ? styles.activeCardStamps : {}) 
          }}
          onClick={() => setActiveView(activeView === 'STAMPS' ? null : 'STAMPS')}
          className="analytics-metric-card"
        >
          <div style={styles.cardHeader}>
            <span style={styles.cardTitle}>Total Stamps Issued</span>
            <span style={{ ...styles.iconWrapper, backgroundColor: 'rgba(34, 197, 94, 0.12)', color: '#22c55e' }}>🎫</span>
          </div>
          <h3 style={styles.metricValue}>{summary.total_stamps_issued.toLocaleString()}</h3>
          <p style={styles.cardFooter}>Click to view 30-day timeline ↗</p>
        </div>

        {/* Card 2: Rewards Redeemed */}
        <div 
          style={{ 
            ...styles.card, 
            ...(activeView === 'REWARDS' ? styles.activeCardRewards : {}) 
          }}
          onClick={() => setActiveView(activeView === 'REWARDS' ? null : 'REWARDS')}
          className="analytics-metric-card"
        >
          <div style={styles.cardHeader}>
            <span style={styles.cardTitle}>Rewards Redeemed</span>
            <span style={{ ...styles.iconWrapper, backgroundColor: 'rgba(234, 179, 8, 0.12)', color: '#eab308' }}>🎁</span>
          </div>
          <h3 style={styles.metricValue}>{summary.rewards_redeemed.toLocaleString()}</h3>
          <p style={styles.cardFooter}>Click to view recent redemptions ↗</p>
        </div>

        {/* Card 3: Customer Split */}
        <div 
          style={{ 
            ...styles.card, 
            ...(activeView === 'CUSTOMERS' ? styles.activeCardCustomers : {}) 
          }}
          onClick={() => setActiveView(activeView === 'CUSTOMERS' ? null : 'CUSTOMERS')}
          className="analytics-metric-card"
        >
          <div style={styles.cardHeader}>
            <span style={styles.cardTitle}>Customer Split</span>
            <span style={{ ...styles.iconWrapper, backgroundColor: 'rgba(59, 130, 246, 0.12)', color: '#3b82f6' }}>👥</span>
          </div>
          <div style={styles.splitValues}>
            <div>
              <span style={styles.splitNum}>{summary.new_customers}</span>
              <span style={styles.splitLabel}>New ({newPercent}%)</span>
            </div>
            <div style={{ textAlign: 'right' }}>
              <span style={styles.splitNum}>{summary.returning_customers}</span>
              <span style={styles.splitLabel}>Returning ({returningPercent}%)</span>
            </div>
          </div>
          <div style={styles.progressBarContainer}>
            <div style={{ ...styles.progressBarFill, width: `${returningPercent}%` }}></div>
          </div>
          <p style={styles.cardFooter}>Click to inspect top customers list ↗</p>
        </div>

        {/* Card 4: Repeat Customer Rate */}
        <div 
          style={{ 
            ...styles.card, 
            ...(activeView === 'CUSTOMERS' ? styles.activeCardCustomers : {}) 
          }}
          onClick={() => setActiveView(activeView === 'CUSTOMERS' ? null : 'CUSTOMERS')}
          className="analytics-metric-card"
        >
          <div style={styles.cardHeader}>
            <span style={styles.cardTitle}>Repeat Customer Rate</span>
            <span style={{ ...styles.iconWrapper, backgroundColor: 'rgba(168, 85, 247, 0.12)', color: '#a855f7' }}>🔄</span>
          </div>
          <h3 style={{ ...styles.metricValue, color: '#a855f7' }}>{summary.repeat_customer_rate}%</h3>
          <p style={styles.cardFooter}>Click to inspect top customers list ↗</p>
        </div>
      </div>

      {/* ==========================================
          DETAILED EXPANDABLE PANEL
          ========================================== */}
      {activeView && (
        <div style={styles.detailsPanel}>
          <div style={styles.panelHeader}>
            <div>
              <h3 style={styles.panelTitle}>
                {activeView === 'STAMPS' && 'Stamps Timeline (Last 30 Days)'}
                {activeView === 'REWARDS' && 'Recent Reward Redemptions'}
                {activeView === 'CUSTOMERS' && 'Top Customer Directory'}
              </h3>
              <p style={styles.panelSubtitle}>
                {activeView === 'STAMPS' && 'Daily volume tracking for stamp additions'}
                {activeView === 'REWARDS' && 'Audit table showing the last 10 loyalty claims'}
                {activeView === 'CUSTOMERS' && 'Top 10 customer accounts sorted by lifetime loyalty progress'}
              </p>
            </div>
            <button 
              onClick={() => setActiveView(null)}
              style={styles.closeButton}
              title="Close Details"
            >
              ✕
            </button>
          </div>

          <div style={styles.panelBody}>
            {/* View A: STAMPS (Recharts LineChart) */}
            {activeView === 'STAMPS' && (
              <div style={styles.chartWrapper}>
                <ResponsiveContainer width="100%" height={320}>
                  <LineChart data={details.stampsTimeline}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#262626" />
                    <XAxis 
                      dataKey="date" 
                      stroke="#737373" 
                      fontSize={11}
                      tickFormatter={formatDate}
                      dy={10}
                    />
                    <YAxis 
                      stroke="#737373" 
                      fontSize={11}
                      allowDecimals={false}
                      dx={-5}
                    />
                    <Tooltip 
                      contentStyle={{ backgroundColor: '#171717', borderColor: '#262626', borderRadius: '8px' }}
                      labelStyle={{ color: '#ffffff', fontWeight: 'bold' }}
                      labelFormatter={formatDate}
                    />
                    <Line 
                      type="monotone" 
                      dataKey="count" 
                      name="Stamps Issued"
                      stroke="#22c55e" 
                      strokeWidth={3}
                      activeDot={{ r: 8 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* View B: REWARDS (Redemption Table) */}
            {activeView === 'REWARDS' && (
              <div style={styles.tableWrapper}>
                {details.recentRewards.length === 0 ? (
                  <p style={styles.emptyText}>No recent reward redemptions recorded.</p>
                ) : (
                  <table style={styles.table}>
                    <thead>
                      <tr>
                        <th style={styles.th}>Customer Name</th>
                        <th style={styles.th}>Phone Number</th>
                        <th style={styles.th}>Total Redemptions</th>
                        <th style={{ ...styles.th, textAlign: 'right' }}>Redeemed At</th>
                      </tr>
                    </thead>
                    <tbody>
                      {details.recentRewards.map((row, index) => (
                        <tr key={index} style={styles.tr}>
                          <td style={styles.td}>{row.user_name || 'Unknown'}</td>
                          <td style={styles.td}>{formatIndianPhone(row.user_phone)}</td>
                          <td style={styles.td}>
                            <span style={{ ...styles.stampsBadge, backgroundColor: 'rgba(59, 130, 246, 0.12)', color: '#3b82f6', border: '1px solid rgba(59, 130, 246, 0.2)' }}>
                              {row.total_redemptions} claims
                            </span>
                          </td>
                          <td style={{ ...styles.td, textAlign: 'right', color: '#a3a3a3' }}>
                            {formatTime(row.created_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {/* View C: CUSTOMERS (Loyal Cards Table) */}
            {activeView === 'CUSTOMERS' && (
              <div style={styles.tableWrapper}>
                {details.topCustomers.length === 0 ? (
                  <p style={styles.emptyText}>No customers directory available yet.</p>
                ) : (
                  <table style={styles.table}>
                    <thead>
                      <tr>
                        <th style={styles.th}>Customer Name</th>
                        <th style={styles.th}>Phone Number</th>
                        <th style={styles.th}>Lifetime Stamps</th>
                        <th style={{ ...styles.th, textAlign: 'right' }}>First Registered</th>
                      </tr>
                    </thead>
                    <tbody>
                      {details.topCustomers.map((row, index) => (
                        <tr key={index} style={styles.tr}>
                          <td style={{ ...styles.td, fontWeight: '600' }}>
                            <span style={styles.rankBadge}>{index + 1}</span>
                            {row.user_name || 'Unknown'}
                          </td>
                          <td style={styles.td}>{formatIndianPhone(row.user_phone)}</td>
                          <td style={styles.td}>
                            <span style={styles.stampsBadge}>
                              {row.lifetime_stamps} stamps
                            </span>
                          </td>
                          <td style={{ ...styles.td, textAlign: 'right', color: '#a3a3a3' }}>
                            {formatDate(row.created_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// Styling definitions adhering to the platform's custom dark theme.
const styles = {
  container: {
    padding: '1.5rem 0',
    fontFamily: "'Inter', system-ui, sans-serif"
  },
  header: {
    marginBottom: '2rem'
  },
  title: {
    fontSize: '1.75rem',
    fontWeight: '700',
    color: '#ffffff',
    margin: '0 0 0.35rem 0',
    letterSpacing: '-0.02em'
  },
  subtitle: {
    fontSize: '0.95rem',
    color: '#a3a3a3',
    margin: 0
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
    gap: '1.5rem'
  },
  card: {
    backgroundColor: '#171717',
    border: '2px solid #262626',
    borderRadius: '12px',
    padding: '1.5rem',
    cursor: 'pointer',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    minHeight: '160px',
    transition: 'transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease'
  },
  activeCardStamps: {
    borderColor: '#22c55e',
    boxShadow: '0 0 15px rgba(34, 197, 94, 0.1)'
  },
  activeCardRewards: {
    borderColor: '#eab308',
    boxShadow: '0 0 15px rgba(234, 179, 8, 0.1)'
  },
  activeCardCustomers: {
    borderColor: '#3b82f6',
    boxShadow: '0 0 15px rgba(59, 130, 246, 0.1)'
  },
  cardHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '1rem'
  },
  cardTitle: {
    fontSize: '0.825rem',
    fontWeight: '700',
    color: '#a3a3a3',
    textTransform: 'uppercase',
    letterSpacing: '0.05em'
  },
  iconWrapper: {
    width: '32px',
    height: '32px',
    borderRadius: '8px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '1.1rem'
  },
  metricValue: {
    fontSize: '2.25rem',
    fontWeight: '800',
    color: '#ffffff',
    margin: '0 0 0.5rem 0',
    lineHeight: '1'
  },
  cardFooter: {
    fontSize: '0.75rem',
    color: '#737373',
    margin: 0
  },
  splitValues: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: '0.5rem'
  },
  splitNum: {
    fontSize: '1.5rem',
    fontWeight: '700',
    color: '#ffffff',
    display: 'block',
    lineHeight: '1.2'
  },
  splitLabel: {
    fontSize: '0.725rem',
    color: '#a3a3a3'
  },
  progressBarContainer: {
    width: '100%',
    height: '8px',
    borderRadius: '4px',
    backgroundColor: '#3b82f6', // New portion (Blue)
    overflow: 'hidden',
    marginBottom: '1rem'
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#a855f7', // Returning portion (Purple)
    borderRadius: '4px 0 0 4px',
    transition: 'width 0.4s ease'
  },
  // Detailed Expandable Panel
  detailsPanel: {
    backgroundColor: '#171717',
    border: '1px solid #262626',
    borderRadius: '12px',
    padding: '2rem 1.75rem',
    marginTop: '2rem',
    animation: 'slideUp 0.3s ease-out'
  },
  panelHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottom: '1px solid #262626',
    paddingBottom: '1.25rem',
    marginBottom: '1.5rem'
  },
  panelTitle: {
    fontSize: '1.25rem',
    fontWeight: '700',
    color: '#ffffff',
    margin: '0 0 0.25rem 0'
  },
  panelSubtitle: {
    fontSize: '0.85rem',
    color: '#a3a3a3',
    margin: 0
  },
  closeButton: {
    background: 'none',
    border: 'none',
    color: '#737373',
    fontSize: '1.1rem',
    cursor: 'pointer',
    padding: '0.25rem 0.5rem',
    transition: 'color 0.15s ease'
  },
  panelBody: {
    width: '100%'
  },
  chartWrapper: {
    paddingTop: '0.5rem',
    backgroundColor: '#0a0a0a',
    borderRadius: '8px',
    padding: '1rem'
  },
  tableWrapper: {
    overflowX: 'auto'
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    textAlign: 'left'
  },
  th: {
    fontSize: '0.75rem',
    fontWeight: '700',
    color: '#a3a3a3',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    padding: '0.75rem 1rem',
    borderBottom: '2px solid #262626'
  },
  tr: {
    borderBottom: '1px solid #262626',
    transition: 'background-color 0.15s ease'
  },
  td: {
    padding: '1rem',
    fontSize: '0.9rem',
    color: '#ffffff'
  },
  rankBadge: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '22px',
    height: '22px',
    borderRadius: '50%',
    backgroundColor: '#262626',
    color: '#a3a3a3',
    fontSize: '0.75rem',
    fontWeight: 'bold',
    marginRight: '0.75rem',
    border: '1px solid #262626'
  },
  stampsBadge: {
    display: 'inline-block',
    padding: '0.25rem 0.5rem',
    borderRadius: '6px',
    backgroundColor: 'rgba(168, 85, 247, 0.12)',
    color: '#a855f7',
    fontSize: '0.75rem',
    fontWeight: '600',
    border: '1px solid rgba(168, 85, 247, 0.2)'
  },
  emptyText: {
    textAlign: 'center',
    color: '#737373',
    padding: '2rem',
    fontSize: '0.9rem',
    margin: 0
  },
  stateContainer: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: '300px',
    textAlign: 'center'
  },
  stateText: {
    color: '#a3a3a3',
    fontSize: '0.95rem',
    marginTop: '1rem'
  },
  spinner: {
    width: '36px',
    height: '36px',
    border: '3px solid rgba(255, 255, 255, 0.1)',
    borderTopColor: '#ffffff',
    borderRadius: '50%',
    animation: 'spin 1s linear infinite'
  },
  errorIcon: {
    fontSize: '2.5rem'
  }
};
