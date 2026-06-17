import { useState, useMemo } from 'react';
import { useAdminApiKeyInfo, useApiKeyMutation } from '../../api/hooks/useAdmin';

export function ApiKeyManagement() {
  const { data: apiKeyData, loading, error, refetch } = useAdminApiKeyInfo();
  const { setApiKey, deleteApiKey, loading: mutationLoading, error: mutationError } = useApiKeyMutation();

  const [newKey, setNewKey] = useState('');
  const [showConfirmDelete, setShowConfirmDelete] = useState(false);

  const apiKeyInfo = useMemo(() => (apiKeyData && apiKeyData.length > 0 ? apiKeyData[0] : null), [apiKeyData]);

  const isConfigured = apiKeyInfo?.tier === 'paid';
  const maskedKeyDisplay = isConfigured ? '••••••••••••••••' : 'Not configured';

  const handleSetKey = async () => {
    if (!newKey.trim()) return;
    const success = await setApiKey(newKey.trim());
    if (success) {
      setNewKey('');
      refetch();
    }
  };

  const handleDeleteKey = async () => {
    const success = await deleteApiKey();
    if (success) {
      setShowConfirmDelete(false);
      refetch();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleSetKey();
    }
  };

  return (
    <section className="admin-section" aria-labelledby="apikey-heading">
      <h3 id="apikey-heading">API Key Management</h3>

      {loading && <p className="admin-loading" role="status">Loading API key status...</p>}
      {error && <p className="admin-error" role="alert">Error: {error}</p>}

      {apiKeyInfo && (
        <div className="admin-apikey-content">
          {/* Current Status */}
          <div className="admin-card-grid admin-card-grid--narrow">
            <div className="admin-card">
              <span className="admin-card-label">Access Tier</span>
              <span className={`admin-card-value ${isConfigured ? 'admin-status--ok' : 'admin-status--inactive'}`}>
                {apiKeyInfo.tier === 'paid' ? 'Paid' : 'Free / Community'}
              </span>
            </div>
            <div className="admin-card">
              <span className="admin-card-label">API Key</span>
              <span className="admin-card-value admin-card-value--mono">{maskedKeyDisplay}</span>
            </div>
            <div className="admin-card">
              <span className="admin-card-label">Configured At</span>
              <span className="admin-card-value">
                {apiKeyInfo.configured_at
                  ? new Date(apiKeyInfo.configured_at).toLocaleString()
                  : 'N/A'}
              </span>
            </div>
          </div>

          {/* Set/Update Key Form */}
          <div className="admin-apikey-form">
            <div className="admin-form-group">
              <label htmlFor="api-key-input" className="admin-form-label">
                {isConfigured ? 'Update API Key' : 'Add API Key'}
              </label>
              <div className="admin-input-group">
                <input
                  id="api-key-input"
                  type="password"
                  value={newKey}
                  onChange={(e) => setNewKey(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Enter your OpenF1 API key"
                  className="admin-input"
                  autoComplete="off"
                  aria-describedby="apikey-help"
                />
                <button
                  className="admin-btn admin-btn--primary"
                  onClick={handleSetKey}
                  disabled={mutationLoading || !newKey.trim()}
                  aria-label={isConfigured ? 'Update API key' : 'Save API key'}
                >
                  {mutationLoading ? 'Saving...' : isConfigured ? 'Update' : 'Save'}
                </button>
              </div>
              <span id="apikey-help" className="admin-help-text">
                A paid API key unlocks live telemetry features. The key is stored securely and never displayed after entry.
              </span>
            </div>
          </div>

          {/* Delete Key */}
          {isConfigured && (
            <div className="admin-apikey-delete">
              {!showConfirmDelete ? (
                <button
                  className="admin-btn admin-btn--danger-outline"
                  onClick={() => setShowConfirmDelete(true)}
                  disabled={mutationLoading}
                  aria-label="Remove API key"
                >
                  Remove API Key
                </button>
              ) : (
                <div className="admin-confirm-delete" role="alertdialog" aria-label="Confirm API key removal">
                  <p>Are you sure? This will switch to the free tier and disable live telemetry.</p>
                  <div className="admin-confirm-actions">
                    <button
                      className="admin-btn admin-btn--danger"
                      onClick={handleDeleteKey}
                      disabled={mutationLoading}
                    >
                      {mutationLoading ? 'Removing...' : 'Confirm Remove'}
                    </button>
                    <button
                      className="admin-btn admin-btn--secondary"
                      onClick={() => setShowConfirmDelete(false)}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {mutationError && <p className="admin-error" role="alert">{mutationError}</p>}
        </div>
      )}
    </section>
  );
}
