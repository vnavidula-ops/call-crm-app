import React, { useMemo, useState } from 'react';
import { X, MessageSquare, AlertTriangle, ExternalLink, Check } from 'lucide-react';
import { AppSettings, Customer, WhatsAppAccountConfig, WhatsAppTemplate } from '../types/crm';
import { DEFAULT_SETTINGS, DEFAULT_WHATSAPP_TEMPLATES, normalizePhone } from '../lib/crmService';

interface WhatsAppDispatcherModalProps {
  customer?: Customer | null;
  initialPhone?: string;
  initialName?: string;
  initialCompany?: string;
  initialRequirement?: string;
  settings: AppSettings | null;
  templates: WhatsAppTemplate[];
  onClose: () => void;
}

export const WhatsAppDispatcherModal: React.FC<WhatsAppDispatcherModalProps> = ({
  customer,
  initialPhone,
  initialName,
  initialCompany,
  initialRequirement,
  settings,
  templates,
  onClose,
}) => {
  const accounts: WhatsAppAccountConfig[] = settings?.whatsappAccounts?.length
    ? settings.whatsappAccounts
    : DEFAULT_SETTINGS.whatsappAccounts;

  const activeTemplates = useMemo(() => {
    const source = templates.length
      ? templates.filter((t) => t.isActive)
      : DEFAULT_WHATSAPP_TEMPLATES.map((t) => ({ ...t, updatedBy: '' }));
    return source;
  }, [templates]);

  const [selectedAccountId, setSelectedAccountId] = useState<'JE' | 'RNLMVL_WP' | 'CMG_WP'>('JE');
  const [phone, setPhone] = useState(
    customer?.whatsappNumber || customer?.mobileNumber || initialPhone || ''
  );
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    activeTemplates[0]?.id || ''
  );

  const hydrateTemplate = (body: string) => {
    return body
      .replace(/\{\{customerName\}\}/g, customer?.customerName || initialName || 'Customer')
      .replace(/\{\{companyName\}\}/g, settings?.companyName || 'Our Company')
      .replace(/\{\{customerCompany\}\}/g, customer?.companyName || initialCompany || '')
      .replace(/\{\{requirement\}\}/g, customer?.requirements || initialRequirement || 'your inquiry')
      .replace(/\{\{officeAddress\}\}/g, settings?.companyAddress || 'our office');
  };

  const [messageText, setMessageText] = useState(() =>
    hydrateTemplate(activeTemplates[0]?.body || 'Hello, ')
  );
  const [confirmedOpen, setConfirmedOpen] = useState(false);

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId) || accounts[0];

  const handleTemplateSelect = (tplId: string) => {
    setSelectedTemplateId(tplId);
    const found = activeTemplates.find((t) => t.id === tplId);
    if (found) {
      setMessageText(hydrateTemplate(found.body));
    }
  };

  const handleConfirmAndOpen = () => {
    if (!selectedAccount?.available) return;
    const cleanPhone = normalizePhone(phone).replace(/^\+/, '');
    if (!cleanPhone) return;

    const encoded = encodeURIComponent(messageText);
    const url = `https://wa.me/${cleanPhone}?text=${encoded}`;
    setConfirmedOpen(true);
    // Open WhatsApp link in a new tab only after explicit staff approval
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-2xl bg-white rounded-xl border border-slate-200 shadow-xl my-8">
        <div className="flex items-center justify-between px-6 py-4 bg-[#0B1F3A] text-white rounded-t-xl">
          <div className="flex items-center gap-3">
            <MessageSquare className="w-5 h-5 text-emerald-300" />
            <div>
              <h2 className="text-base font-semibold">WhatsApp Account & Message Dispatcher</h2>
              <p className="text-xs text-slate-300">
                Select exact sending account, review template, and confirm before opening WhatsApp
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Step 1: Select WhatsApp Account */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-2">
              1. Select Sending WhatsApp Account (Required)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {accounts.map((acc) => {
                const isSelected = acc.id === selectedAccountId;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => {
                      setSelectedAccountId(acc.id);
                      setConfirmedOpen(false);
                    }}
                    className={`text-left p-3.5 rounded-lg border transition-colors ${
                      isSelected
                        ? 'border-[#1D4ED8] bg-blue-50/70'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-semibold text-slate-900">{acc.label}</span>
                      {isSelected && <Check className="w-4 h-4 text-[#1D4ED8]" />}
                    </div>
                    <p className="text-xs text-slate-600">{acc.appType}</p>
                    <p className="text-[11px] font-mono text-slate-400 mt-1">{acc.packageName}</p>
                    {!acc.available && (
                      <p className="text-[11px] font-medium text-red-700 mt-1">
                        Unavailable in Settings
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {!selectedAccount?.available && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
              <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Selected WhatsApp Account Unavailable</p>
                <p className="mt-0.5 leading-relaxed">
                  <strong>{selectedAccount?.label}</strong> ({selectedAccount?.packageName}) is currently marked unavailable.
                  Call CRM will not silently switch to another account. Please select an available account or enable it in Admin Settings.
                </p>
              </div>
            </div>
          )}

          {/* Step 2: Phone & Template */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                2. Customer WhatsApp Number
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+971501234567"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                3. Message Template
              </label>
              <select
                value={selectedTemplateId}
                onChange={(e) => handleTemplateSelect(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {activeTemplates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.category} — {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Step 3: Edit Message */}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              4. Review & Edit Message Before Sending
            </label>
            <textarea
              rows={5}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Messages are never sent automatically. Clicking confirm prepares the recipient and message in{' '}
              <strong>{selectedAccount?.label}</strong> for your final send approval.
            </p>
          </div>

          {confirmedOpen && (
            <div className="px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
              Prepared WhatsApp message for <strong>{phone}</strong> via{' '}
              <strong>{selectedAccount?.label}</strong>. On Android phones, the native app opens{' '}
              <span className="font-mono">{selectedAccount?.packageName}</span> directly.
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Close
            </button>
            <button
              type="button"
              disabled={!selectedAccount?.available || !normalizePhone(phone) || !messageText.trim()}
              onClick={handleConfirmAndOpen}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors disabled:opacity-50"
            >
              <ExternalLink className="w-4 h-4" />
              Confirm & Open {selectedAccount?.label}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
