import React, { useEffect, useState } from 'react';
import { Download, Smartphone, Copy, Check, FolderCode } from 'lucide-react';

interface AndroidFile {
  path: string;
  content: string;
}

export const AndroidStudioView: React.FC = () => {
  const [files, setFiles] = useState<AndroidFile[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch('/api/android-files')
      .then((res) => res.json())
      .then((data) => {
        const list: AndroidFile[] = data.files || [];
        setFiles(list);
        if (list.length > 0) {
          const preferred =
            list.find((f) => f.path.endsWith('README_APK_BUILD.md')) || list[0];
          setSelectedPath(preferred.path);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const activeFile = files.find((f) => f.path === selectedPath);

  const handleCopy = async () => {
    if (!activeFile) return;
    await navigator.clipboard.writeText(activeFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Native Android Kotlin Studio Project (com.callcrm.app)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Complete Jetpack Compose, Call State/SIM Detection, 3CX Listener, ML Kit OCR, 3-Account WhatsApp Dispatcher, WorkManager Reminders & PDF Export
          </p>
        </div>

        <a
          href="/api/android-project.zip"
          download="CallCRM-AndroidStudio-Project.zip"
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
        >
          <Download className="w-4 h-4" />
          Download Android Studio Project (.zip)
        </a>
      </div>

      {/* Build Steps Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
        <div>
          <p className="font-semibold text-slate-900">01. Download & Extract</p>
          <p className="text-slate-600 mt-1">
            Download the ZIP bundle and open <span className="font-mono">CallCRM-Android/</span> in Android Studio Ladybug or newer.
          </p>
        </div>
        <div>
          <p className="font-semibold text-slate-900">02. Add google-services.json</p>
          <p className="text-slate-600 mt-1">
            Download <span className="font-mono">google-services.json</span> from Firebase Console project{' '}
            <span className="font-mono">call-and-visit-crm</span> into <span className="font-mono">app/</span>.
          </p>
        </div>
        <div>
          <p className="font-semibold text-slate-900">03. Gradle Sync</p>
          <p className="text-slate-600 mt-1">
            Compile SDK 35, Min SDK 26, Kotlin 2.0, Jetpack Compose BOM, Firebase BOM, ML Kit Text Recognition, CameraX.
          </p>
        </div>
        <div>
          <p className="font-semibold text-slate-900">04. Build Signed APK</p>
          <p className="text-slate-600 mt-1">
            Run <span className="font-mono">./gradlew assembleRelease</span> or Android Studio Build &gt; Generate Signed APK.
          </p>
        </div>
      </div>

      {/* Code Browser */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[540px]">
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50/60 overflow-y-auto max-h-[600px]">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-2 text-xs font-semibold text-slate-700">
            <FolderCode className="w-4 h-4 text-[#1D4ED8]" />
            Android Project Files ({files.length})
          </div>
          {loading ? (
            <p className="p-4 text-xs text-slate-500">Loading Kotlin project files...</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {files.map((f) => (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => setSelectedPath(f.path)}
                  className={`w-full text-left px-4 py-2.5 text-xs font-mono truncate transition-colors ${
                    selectedPath === f.path
                      ? 'bg-[#0B1F3A] text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {f.path}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-8 flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-white">
            <div className="flex items-center gap-2 text-xs font-mono text-slate-800 truncate">
              <Smartphone className="w-4 h-4 text-slate-500 shrink-0" />
              <span className="truncate">{activeFile?.path || 'Select a file'}</span>
            </div>
            {activeFile && (
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded hover:bg-slate-100 shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            )}
          </div>
          <pre className="flex-1 p-4 text-xs font-mono text-slate-800 bg-slate-50 overflow-auto max-h-[540px] leading-relaxed">
            {activeFile?.content || 'Select a file on the left to inspect its Kotlin/Gradle source code.'}
          </pre>
        </div>
      </div>
    </div>
  );
};
