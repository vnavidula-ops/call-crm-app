import React, { useRef, useState } from 'react';
import { X, Camera, Upload, ScanText, CheckCircle2 } from 'lucide-react';
import { Customer, StaffMember } from '../types/crm';

interface BusinessCardScannerModalProps {
  currentUser: StaffMember;
  onClose: () => void;
  onSaveCustomer: (data: Partial<Customer> & { customerName: string; mobileNumber: string }) => Promise<void>;
}

export const BusinessCardScannerModal: React.FC<BusinessCardScannerModalProps> = ({
  currentUser,
  onClose,
  onSaveCustomer,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [customerName, setCustomerName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [designation, setDesignation] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const startCamera = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 50);
    } catch {
      setError('Camera access was denied or unavailable. Upload a business card photo instead.');
    }
  };

  // Compress image safely under Firestore's 120KB field limit
  const compressDataUrl = (rawDataUrl: string): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxW = 720;
        const scale = img.width > maxW ? maxW / img.width : 1;
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.72));
        } else {
          resolve(rawDataUrl);
        }
      };
      img.onerror = () => resolve(rawDataUrl);
      img.src = rawDataUrl;
    });
  };

  const runOcr = async (dataUrl: string) => {
    setExtracting(true);
    setError(null);
    try {
      const compressed = await compressDataUrl(dataUrl);
      setPreviewDataUrl(compressed);
      const res = await fetch('/api/ocr-business-card', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: compressed,
          mimeType: 'image/jpeg',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'OCR service error.');
      }
      setCustomerName(data.customerName || '');
      setCompanyName(data.companyName || '');
      setDesignation(data.designation || '');
      setMobileNumber(data.phoneNumber || '');
      setEmail(data.email || '');
      setAddress(data.address || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not extract business card text.');
    } finally {
      setExtracting(false);
    }
  };

  const handleCapturePhoto = async () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 1280;
    canvas.height = videoRef.current.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    stopCamera();
    await runOcr(dataUrl);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        runOcr(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !mobileNumber.trim()) {
      setError('Customer Name and Mobile Number are required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSaveCustomer({
        customerName: customerName.trim(),
        companyName: companyName.trim(),
        contactPerson: designation.trim()
          ? `${customerName.trim()} (${designation.trim()})`
          : customerName.trim(),
        mobileNumber: mobileNumber.trim(),
        whatsappNumber: mobileNumber.trim(),
        email: email.trim(),
        address: address.trim(),
        customerStatus: 'Lead',
        assignedStaffId: currentUser.uid,
        assignedStaffName: currentUser.displayName,
        businessCardImageUrl: previewDataUrl.slice(0, 118000),
      });
      stopCamera();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save customer.');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-2xl bg-white rounded-xl border border-slate-200 shadow-xl my-8">
        <div className="flex items-center justify-between px-6 py-4 bg-[#0B1F3A] text-white rounded-t-xl">
          <div className="flex items-center gap-3">
            <ScanText className="w-5 h-5 text-blue-300" />
            <div>
              <h2 className="text-base font-semibold">Business Card Scanner (OCR)</h2>
              <p className="text-xs text-slate-300">
                Capture or upload a card to extract details into an editable customer form
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={cameraActive ? handleCapturePhoto : startCamera}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors"
            >
              <Camera className="w-4 h-4" />
              {cameraActive ? 'Take Photo & Extract' : 'Open Camera'}
            </button>

            <label className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer transition-colors">
              <Upload className="w-4 h-4" />
              Upload Card Image
              <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
            </label>

            {extracting && (
              <span className="text-xs font-medium text-blue-700">Extracting card text...</span>
            )}
          </div>

          {cameraActive && (
            <div className="rounded-lg overflow-hidden border border-slate-200 bg-slate-950">
              <video ref={videoRef} autoPlay playsInline className="w-full max-h-64 object-contain" />
            </div>
          )}

          {previewDataUrl && !cameraActive && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 flex items-center gap-4">
              <img
                src={previewDataUrl}
                alt="Scanned business card"
                className="w-36 h-22 object-cover rounded border border-slate-200"
              />
              <div className="text-xs text-slate-600">
                <p className="font-medium text-slate-800">Card image attached</p>
                <p className="mt-0.5">Original photo will be saved with the customer record.</p>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              {error}
            </div>
          )}

          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Customer Name *
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Company Name
                </label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Phone Number *
                </label>
                <input
                  type="text"
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Designation
                </label>
                <input
                  type="text"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  onClose();
                }}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" />
                {saving ? 'Saving Customer...' : 'Save Scanned Customer'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
