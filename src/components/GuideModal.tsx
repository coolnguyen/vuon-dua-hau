import { useEffect, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Check,
  Copy,
  Download,
  Flame,
  Keyboard,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import {
  exportProgressBackup,
  importProgressBackup,
  type BackupImportResult,
} from '../core/backup';
import { MEDAL_TIERS } from '../core/progression';
import { getDailyDateKey } from '../core/rng';

interface GuideModalProps {
  open: boolean;
  totalGameCount: number;
  onClose: () => void;
  onRestored: (res: Extract<BackupImportResult, { ok: true }>) => void;
}

type GuideTab = 'guide' | 'backup';

export function GuideModal({
  open,
  totalGameCount,
  onClose,
  onRestored,
}: GuideModalProps) {
  const [tab, setTab] = useState<GuideTab>('guide');
  const [jsonInput, setJsonInput] = useState('');
  const [copied, setCopied] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    setStatusMsg(null);
    setCopied(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open]);

  if (!open) return null;

  const handleCopyBackup = () => {
    const raw = JSON.stringify(exportProgressBackup(), null, 2);
    setJsonInput(raw);
    const done = () => {
      setCopied(true);
      setStatusMsg({
        tone: 'ok',
        text: 'Đã sao chép mã sao lưu JSON vào bộ nhớ tạm.',
      });
      window.setTimeout(() => setCopied(false), 2000);
    };

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(raw).then(done).catch(() => {
        fallbackCopy(raw);
        done();
      });
    } else {
      fallbackCopy(raw);
      done();
    }
  };

  const fallbackCopy = (text: string) => {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    } catch {
      // Ignore fallback copy restrictions
    }
  };

  const handleDownloadBackup = () => {
    try {
      const raw = JSON.stringify(exportProgressBackup(), null, 2);
      const blob = new Blob([raw], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `khu-vuon-vat-ly-backup-${getDailyDateKey()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setStatusMsg({
        tone: 'ok',
        text: 'Đã xuất file sao lưu tiến trình (.json) về máy.',
      });
    } catch {
      handleCopyBackup();
    }
  };

  const applyImportText = (raw: string) => {
    const res = importProgressBackup(raw);
    if ('error' in res) {
      setStatusMsg({ tone: 'err', text: res.error });
      return;
    }
    onRestored(res);
    setStatusMsg({
      tone: 'ok',
      text: `Khôi phục thành công kỷ lục của ${res.restoredGames} trò chơi và ${res.favoritesCount} mục yêu thích!`,
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setJsonInput(content);
      applyImportText(content);
    };
    reader.onerror = () => {
      setStatusMsg({ tone: 'err', text: 'Không thể đọc file vừa chọn.' });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="hub-guide-modal-title"
      data-testid="hub-guide-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#050C12]/82"
    >
      <div className="w-full max-w-[560px] max-h-[90dvh] overflow-y-auto rounded-2xl border border-[#2C4A5E] bg-[#11202B] text-[#F5F0E4] p-5 sm:p-6 shadow-[0_24px_56px_rgba(2,8,14,0.78)] animate-gentle-pop">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#F5AA33]/15 border border-[#F5AA33]/40 flex items-center justify-center text-[#F5AA33] shrink-0">
              <BookOpen className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="hub-guide-modal-title"
                className="font-display text-lg sm:text-xl font-extrabold tracking-tight"
              >
                Hướng dẫn & Quản lý Tiến trình
              </h2>
              <p className="text-xs text-[#9BB5C6]">
                {totalGameCount} trò chơi chạy 100% offline · Tự động lưu trên thiết bị
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng hướng dẫn"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-[#172B3A] hover:bg-[#1F394D] border border-[#2C4A5E] flex items-center justify-center text-[#B8CEDC] hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="mt-4 grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#0B161F] border border-[#213849]">
          <button
            type="button"
            onClick={() => {
              setTab('guide');
              setStatusMsg(null);
            }}
            className={`min-h-[36px] rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              tab === 'guide'
                ? 'bg-[#F5AA33] text-[#0B1220]'
                : 'text-[#B4CAD8] hover:text-[#F6F1E5]'
            }`}
          >
            <Keyboard className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Cẩm nang & Phím tắt</span>
          </button>
          <button
            type="button"
            data-testid="guide-backup-tab"
            onClick={() => {
              setTab('backup');
              setStatusMsg(null);
            }}
            className={`min-h-[36px] rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              tab === 'backup'
                ? 'bg-[#F5AA33] text-[#0B1220]'
                : 'text-[#B4CAD8] hover:text-[#F6F1E5]'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sao lưu / Khôi phục</span>
          </button>
        </div>

        {tab === 'guide' ? (
          <div className="mt-4 space-y-4 text-xs">
            {/* Medal & Fever Progression */}
            <section className="rounded-xl bg-[#0C1821] border border-[#213849] p-3.5 space-y-2.5">
              <div className="font-extrabold text-[#F5C562] inline-flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                <Award className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Mốc Huy Chương & Chuỗi Fever</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {MEDAL_TIERS.map((m) => (
                  <div
                    key={m.tier}
                    className="rounded-lg bg-[#132330] border border-[#254053] px-2.5 py-2"
                  >
                    <div className="font-extrabold" style={{ color: m.color }}>
                      {m.label}
                    </div>
                    <div className="text-[11px] text-[#9BB5C6] tabular-nums mt-0.5">
                      ≥ {m.minScore.toLocaleString('vi-VN')} đ
                    </div>
                  </div>
                ))}
              </div>
              <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[#B7CDD9]">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Flame className="w-3.5 h-3.5 text-[#38BDF8]" aria-hidden="true" />
                  Combo 5+: <strong className="text-[#38BDF8]">×1.5</strong>
                </span>
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Flame className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
                  Combo 10+: <strong className="text-[#F59E0B]">×2</strong>
                </span>
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Flame className="w-3.5 h-3.5 text-[#F472B6]" aria-hidden="true" />
                  Combo 15+: <strong className="text-[#F472B6]">×3</strong>
                </span>
              </div>
            </section>

            {/* Keyboard & Touch Shortcuts */}
            <section className="rounded-xl bg-[#0C1821] border border-[#213849] p-3.5 space-y-2">
              <div className="font-extrabold text-[#8ED8F8] uppercase tracking-wider text-[11px]">
                Phím tắt nhanh trên máy tính & điện thoại
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[#D8E5EC]">
                <div className="flex items-center justify-between rounded-lg bg-[#132330] px-2.5 py-1.5">
                  <span>Tìm nhanh trò chơi</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-[#0B161F] border border-[#2E4D63] font-mono text-[11px] text-[#F5AA33]">
                    /
                  </kbd>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-[#132330] px-2.5 py-1.5">
                  <span>Mở nhanh 10 trò Vật lý</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-[#0B161F] border border-[#2E4D63] font-mono text-[11px] text-[#F5AA33]">
                    1–9, 0
                  </kbd>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-[#132330] px-2.5 py-1.5">
                  <span>Tạm dừng / Tiếp tục</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-[#0B161F] border border-[#2E4D63] font-mono text-[11px] text-[#F5AA33]">
                    P / Esc
                  </kbd>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-[#132330] px-2.5 py-1.5">
                  <span>Chơi lại tức thì</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-[#0B161F] border border-[#2E4D63] font-mono text-[11px] text-[#F5AA33]">
                    R
                  </kbd>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-[#132330] px-2.5 py-1.5">
                  <span>Bật / Tắt âm thanh</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-[#0B161F] border border-[#2E4D63] font-mono text-[11px] text-[#F5AA33]">
                    M
                  </kbd>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-[#132330] px-2.5 py-1.5">
                  <span>Mở bảng Hướng dẫn</span>
                  <kbd className="px-1.5 py-0.5 rounded bg-[#0B161F] border border-[#2E4D63] font-mono text-[11px] text-[#F5AA33]">
                    ?
                  </kbd>
                </div>
              </div>
              <p className="text-[11px] text-[#9BB5C6] leading-relaxed pt-1">
                Trên điện thoại, mỗi trò chơi tự động hiển thị cụm phím cảm ứng thích ứng bên dưới khung hình và có thể xem lại luật ngay trong màn Tạm dừng.
              </p>
            </section>
          </div>
        ) : (
          <div className="mt-4 space-y-3.5 text-xs">
            <p className="text-[#B4CAD8] leading-relaxed">
              Xuất toàn bộ kỷ lục, huy chương và danh sách yêu thích của cả {totalGameCount} trò chơi ra định dạng JSON để lưu trữ hoặc chuyển sang thiết bị khác hoàn toàn offline.
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="backup-download-btn"
                onClick={handleDownloadBackup}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#F5AA33] hover:bg-[#E59922] text-[#0B1220] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tải file .json</span>
              </button>
              <button
                type="button"
                data-testid="backup-copy-btn"
                onClick={handleCopyBackup}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#172C3B] hover:bg-[#1F3A4E] border border-[#2E4D63] text-[#EAE4D7] font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-[#4CE39B]" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{copied ? 'Đã sao chép' : 'Sao chép JSON'}</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#172C3B] hover:bg-[#1F3A4E] border border-[#2E4D63] text-[#EAE4D7] font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Nhập từ file .json</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>

            <div className="space-y-2">
              <label
                htmlFor="backup-json-textarea"
                className="block text-[11px] font-bold text-[#9BB5C6]"
              >
                Hoặc dán nội dung JSON sao lưu vào ô dưới đây để khôi phục:
              </label>
              <textarea
                id="backup-json-textarea"
                data-testid="backup-json-textarea"
                rows={5}
                value={jsonInput}
                onChange={(e) => setJsonInput(e.target.value)}
                placeholder='{"schema":"kvvl_backup_v1", ...}'
                className="w-full rounded-xl bg-[#0B151E] border border-[#264154] p-2.5 font-mono text-[11px] text-[#E6EFF5] placeholder-[#607B8C] focus:outline-none focus:border-[#F5AA33]"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  data-testid="backup-restore-btn"
                  onClick={() => applyImportText(jsonInput)}
                  className="min-h-[36px] px-4 rounded-xl bg-[#2D7A4D] hover:bg-[#256640] text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Khôi phục từ JSON</span>
                </button>
              </div>
            </div>

            {statusMsg && (
              <div
                role="status"
                data-testid="backup-status-msg"
                className={`rounded-xl border px-3 py-2 font-semibold ${
                  statusMsg.tone === 'ok'
                    ? 'bg-[#0F2E24] border-[#2C7A5B] text-[#7CF2B9]'
                    : 'bg-[#35161B] border-[#7F2D3A] text-[#FCA5A5]'
                }`}
              >
                {statusMsg.text}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
