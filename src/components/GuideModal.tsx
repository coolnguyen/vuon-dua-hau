import { useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Flame,
  Keyboard,
  RotateCcw,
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
import { ModalDialog } from './ui/ModalDialog';

interface GuideModalProps {
  open: boolean;
  totalGameCount: number;
  onClose: () => void;
  onRestored: (res: Extract<BackupImportResult, { ok: true }>) => void;
}

type GuideTab = 'guide' | 'backup';
type RestoreMode = 'merge' | 'overwrite';

export function GuideModal({
  open,
  totalGameCount,
  onClose,
  onRestored,
}: GuideModalProps) {
  const [tab, setTab] = useState<GuideTab>('guide');
  const [restoreMode, setRestoreMode] = useState<RestoreMode>('merge');
  const [jsonInput, setJsonInput] = useState('');
  const [copied, setCopied] = useState(false);
  const [undoSnapshot, setUndoSnapshot] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const guideTabRef = useRef<HTMLButtonElement | null>(null);
  const backupTabRef = useRef<HTMLButtonElement | null>(null);

  const fallbackCopy = (text: string): boolean => {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  };

  const handleCopyBackup = () => {
    const raw = JSON.stringify(exportProgressBackup(), null, 2);
    const onCopied = () => {
      setCopied(true);
      setStatusMsg({
        tone: 'ok',
        text: 'Đã sao chép mã sao lưu JSON vào bộ nhớ tạm.',
      });
      window.setTimeout(() => setCopied(false), 2000);
    };
    const onFailed = () => {
      if (!jsonInput.trim()) setJsonInput(raw);
      setStatusMsg({
        tone: 'err',
        text: 'Trình duyệt chặn tự sao chép. Vui lòng chọn nút Tải file .json hoặc sao chép thủ công.',
      });
    };

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(raw).then(onCopied).catch(() => {
        if (fallbackCopy(raw)) onCopied();
        else onFailed();
      });
    } else if (fallbackCopy(raw)) {
      onCopied();
    } else {
      onFailed();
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

  const applyImportText = (raw: string, mode: RestoreMode = restoreMode) => {
    const previousSnapshot = JSON.stringify(exportProgressBackup());
    const res = importProgressBackup(raw, { mode });
    if ('error' in res) {
      setStatusMsg({ tone: 'err', text: res.error });
      return;
    }
    setUndoSnapshot(previousSnapshot);
    onRestored(res);
    setStatusMsg({
      tone: 'ok',
      text:
        mode === 'merge'
          ? `Đã gộp giữ kỷ lục cao nhất của ${res.restoredGames} trò chơi và ${res.favoritesCount} mục yêu thích!`
          : `Đã ghi đè khôi phục kỷ lục của ${res.restoredGames} trò chơi và ${res.favoritesCount} mục yêu thích!`,
    });
  };

  const handleUndoRestore = () => {
    if (!undoSnapshot) return;
    const res = importProgressBackup(undoSnapshot, { mode: 'overwrite' });
    if ('error' in res) {
      setStatusMsg({ tone: 'err', text: res.error });
      return;
    }
    setUndoSnapshot(null);
    onRestored(res);
    setStatusMsg({
      tone: 'ok',
      text: 'Đã hoàn tác về tiến trình trước lúc khôi phục.',
    });
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setJsonInput(content);
      applyImportText(content, restoreMode);
    };
    reader.onerror = () => {
      setStatusMsg({ tone: 'err', text: 'Không thể đọc file vừa chọn.' });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleTabKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const next: GuideTab =
        e.key === 'Home'
          ? 'guide'
          : e.key === 'End'
            ? 'backup'
            : tab === 'guide'
              ? 'backup'
              : 'guide';
      setTab(next);
      setStatusMsg(null);
      (next === 'guide' ? guideTabRef : backupTabRef).current?.focus();
    }
  };

  const hasJsonInput = jsonInput.trim().length > 0;

  return (
    <ModalDialog
      open={open}
      labelledBy="hub-guide-modal-title"
      theme="dark"
      dismissible
      onRequestClose={onClose}
      testId="hub-guide-modal"
      panelClassName="w-full max-w-[568px] rounded-2xl border border-[#305166] bg-[#11202B] text-[#F5F0E4] p-5 sm:p-6 shadow-[0_24px_60px_rgba(2,8,14,0.78)]"
    >
      {/* Modal Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#F5AA33]/15 border border-[#F5AA33]/40 flex items-center justify-center text-[#F5AA33] shrink-0">
            <BookOpen className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2
              id="hub-guide-modal-title"
              className="font-display text-lg sm:text-xl font-extrabold tracking-tight"
            >
              Hướng dẫn & Quản lý Tiến trình
            </h2>
            <p className="text-xs text-[#A5BFCE]">
              {totalGameCount} trò chơi chạy 100% offline · Tự động lưu trên thiết bị
            </p>
          </div>
        </div>
        <button
          type="button"
          aria-label="Đóng hướng dẫn"
          onClick={onClose}
          className="touch-target w-10 h-10 rounded-xl bg-[#172B3A] hover:bg-[#1F394D] border border-[#315268] flex items-center justify-center text-[#C9DCE8] hover:text-white cursor-pointer shrink-0 transition-colors"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Accessible WAI-ARIA Tablist */}
      <div
        role="tablist"
        aria-label="Danh mục hướng dẫn"
        onKeyDown={handleTabKeyDown}
        className="mt-4 grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#0B161F] border border-[#264255]"
      >
        <button
          ref={guideTabRef}
          id="guide-tab-guide"
          role="tab"
          type="button"
          aria-selected={tab === 'guide'}
          aria-controls="guide-panel-guide"
          tabIndex={tab === 'guide' ? 0 : -1}
          onClick={() => {
            setTab('guide');
            setStatusMsg(null);
          }}
          className={`relative min-h-[40px] rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            tab === 'guide'
              ? 'bg-[#F5AA33] text-[#0B1220] border-b-2 border-[#0B1220]'
              : 'text-[#C2D6E3] hover:text-[#F6F1E5]'
          }`}
        >
          <Keyboard className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Cẩm nang & Phím tắt</span>
        </button>
        <button
          ref={backupTabRef}
          id="guide-tab-backup"
          role="tab"
          type="button"
          data-testid="guide-backup-tab"
          aria-selected={tab === 'backup'}
          aria-controls="guide-panel-backup"
          tabIndex={tab === 'backup' ? 0 : -1}
          onClick={() => {
            setTab('backup');
            setStatusMsg(null);
          }}
          className={`relative min-h-[40px] rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            tab === 'backup'
              ? 'bg-[#F5AA33] text-[#0B1220] border-b-2 border-[#0B1220]'
              : 'text-[#C2D6E3] hover:text-[#F6F1E5]'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Sao lưu / Khôi phục</span>
        </button>
      </div>

      {tab === 'guide' ? (
        <div
          id="guide-panel-guide"
          role="tabpanel"
          aria-labelledby="guide-tab-guide"
          className="mt-4 space-y-4 text-xs"
        >
          {/* Medal & Fever Progression */}
          <section className="rounded-xl bg-[#0C1821] border border-[#264255] p-3.5 space-y-2.5">
            <div className="font-extrabold text-[#F5C562] inline-flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
              <Award className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Mốc Huy Chương & Chuỗi Fever</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {MEDAL_TIERS.map((m) => (
                <div
                  key={m.tier}
                  className="rounded-lg bg-[#132330] border border-[#2C4A5E] px-2.5 py-2"
                >
                  <div className="font-extrabold" style={{ color: m.color }}>
                    {m.label}
                  </div>
                  <div className="text-[11px] text-[#A8C0D0] tabular-nums mt-0.5">
                    ≥ {m.minScore.toLocaleString('vi-VN')} đ
                  </div>
                </div>
              ))}
            </div>
            <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[#C5D8E4]">
              <span className="inline-flex items-center gap-1 font-semibold">
                <Flame className="w-3.5 h-3.5 text-[#38BDF8]" aria-hidden="true" />
                Combo 5+: <strong className="text-[#7DD3FC]">×1.5</strong>
              </span>
              <span className="inline-flex items-center gap-1 font-semibold">
                <Flame className="w-3.5 h-3.5 text-[#F59E0B]" aria-hidden="true" />
                Combo 10+: <strong className="text-[#FBBF24]">×2</strong>
              </span>
              <span className="inline-flex items-center gap-1 font-semibold">
                <Flame className="w-3.5 h-3.5 text-[#F472B6]" aria-hidden="true" />
                Combo 15+: <strong className="text-[#F9A8D4]">×3</strong>
              </span>
            </div>
          </section>

          {/* Keyboard & Touch Shortcuts */}
          <section className="rounded-xl bg-[#0C1821] border border-[#264255] p-3.5 space-y-2">
            <div className="font-extrabold text-[#8ED8F8] uppercase tracking-wider text-[11px]">
              Phím tắt nhanh trên máy tính & điện thoại
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[#E0ECF3]">
              <div className="flex items-center justify-between gap-2 rounded-lg bg-[#132330] px-2.5 py-1.5">
                <span>Tìm nhanh trò chơi</span>
                <kbd className="px-1.5 py-0.5 rounded bg-[#0B161F] border border-[#34566E] font-mono text-[11px] text-[#F5B94E]">
                  /
                </kbd>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-lg bg-[#132330] px-2.5 py-1.5">
                <span>Mở nhanh 10 trò Vật lý</span>
                <kbd className="px-1.5 py-0.5 rounded bg-[#0B161F] border border-[#34566E] font-mono text-[11px] text-[#F5B94E]">
                  1–9, 0
                </kbd>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-lg bg-[#132330] px-2.5 py-1.5">
                <span>Tạm dừng / Tiếp tục</span>
                <kbd className="px-1.5 py-0.5 rounded bg-[#0B161F] border border-[#34566E] font-mono text-[11px] text-[#F5B94E]">
                  P / Esc
                </kbd>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-lg bg-[#132330] px-2.5 py-1.5">
                <span>Chơi lại tức thì</span>
                <kbd className="px-1.5 py-0.5 rounded bg-[#0B161F] border border-[#34566E] font-mono text-[11px] text-[#F5B94E]">
                  R
                </kbd>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-lg bg-[#132330] px-2.5 py-1.5">
                <span>Bật / Tắt âm thanh</span>
                <kbd className="px-1.5 py-0.5 rounded bg-[#0B161F] border border-[#34566E] font-mono text-[11px] text-[#F5B94E]">
                  M
                </kbd>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-lg bg-[#132330] px-2.5 py-1.5">
                <span>Mở bảng Hướng dẫn</span>
                <kbd className="px-1.5 py-0.5 rounded bg-[#0B161F] border border-[#34566E] font-mono text-[11px] text-[#F5B94E]">
                  ?
                </kbd>
              </div>
            </div>
            <p className="text-[11px] text-[#A8C0D0] leading-relaxed pt-1">
              Trên điện thoại, mỗi trò chơi tự động hiển thị cụm phím cảm ứng thích ứng bên dưới khung hình và có thể xem lại luật ngay trong màn Tạm dừng.
            </p>
          </section>
        </div>
      ) : (
        <div
          id="guide-panel-backup"
          role="tabpanel"
          aria-labelledby="guide-tab-backup"
          className="mt-4 space-y-3.5 text-xs"
        >
          <p className="text-[#C2D6E3] leading-relaxed">
            Xuất toàn bộ kỷ lục, huy chương và danh sách yêu thích của cả {totalGameCount} trò chơi ra định dạng JSON để lưu trữ hoặc chuyển sang thiết bị khác hoàn toàn offline.
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="backup-download-btn"
              onClick={handleDownloadBackup}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#F5AA33] hover:bg-[#E59922] text-[#0B1220] font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tải file .json</span>
            </button>
            <button
              type="button"
              data-testid="backup-copy-btn"
              onClick={handleCopyBackup}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#172C3B] hover:bg-[#1F3A4E] border border-[#33556E] text-[#F1ECE0] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[#5CE6A5]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copied ? 'Đã sao chép' : 'Sao chép JSON'}</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#172C3B] hover:bg-[#1F3A4E] border border-[#33556E] text-[#F1ECE0] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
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

          {/* Safe Merge vs Overwrite strategy */}
          <fieldset className="rounded-xl bg-[#0C1821] border border-[#264255] p-2.5">
            <legend className="px-1 text-[11px] font-bold text-[#A5BFCE]">
              Chế độ khôi phục
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="flex items-start gap-2 rounded-lg p-2 bg-[#132330] border border-[#2C4A5E] cursor-pointer">
                <input
                  type="radio"
                  name="backup-restore-mode"
                  value="merge"
                  checked={restoreMode === 'merge'}
                  onChange={() => setRestoreMode('merge')}
                  className="mt-0.5 accent-[#4CE39B]"
                />
                <span>
                  <span className="block font-bold text-[#F5F0E4]">Gộp giữ kỷ lục cao nhất</span>
                  <span className="block text-[11px] text-[#A8C0D0]">An toàn, không mất kỷ lục hiện có</span>
                </span>
              </label>
              <label className="flex items-start gap-2 rounded-lg p-2 bg-[#132330] border border-[#2C4A5E] cursor-pointer">
                <input
                  type="radio"
                  name="backup-restore-mode"
                  value="overwrite"
                  checked={restoreMode === 'overwrite'}
                  onChange={() => setRestoreMode('overwrite')}
                  className="mt-0.5 accent-[#F5AA33]"
                />
                <span>
                  <span className="block font-bold text-[#F5F0E4]">Ghi đè toàn bộ</span>
                  <span className="block text-[11px] text-[#A8C0D0]">Thay thế bằng đúng dữ liệu sao lưu</span>
                </span>
              </label>
            </div>
          </fieldset>

          <div className="space-y-2">
            <label
              htmlFor="backup-json-textarea"
              className="block text-[11px] font-bold text-[#A8C0D0]"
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
              className="w-full rounded-xl bg-[#0B151E] border border-[#2F4E63] p-2.5 font-mono text-[11px] text-[#EAF2F7] placeholder-[#8CA7B8] focus:border-[#F5AA33]"
            />
            <div className="flex flex-wrap items-center justify-end gap-2">
              {undoSnapshot && (
                <button
                  type="button"
                  onClick={handleUndoRestore}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#172C3B] hover:bg-[#1F3A4E] border border-[#33556E] text-[#F5F0E4] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Hoàn tác khôi phục</span>
                </button>
              )}
              <button
                type="button"
                data-testid="backup-restore-btn"
                disabled={!hasJsonInput}
                onClick={() => applyImportText(jsonInput, restoreMode)}
                className="min-h-[40px] px-4 rounded-xl bg-[#246E44] hover:bg-[#1E5C39] disabled:opacity-45 disabled:cursor-not-allowed text-white font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Khôi phục từ JSON</span>
              </button>
            </div>
          </div>

          {statusMsg && (
            <div
              role={statusMsg.tone === 'err' ? 'alert' : 'status'}
              aria-live={statusMsg.tone === 'err' ? 'assertive' : 'polite'}
              data-testid="backup-status-msg"
              className={`rounded-xl border px-3 py-2.5 font-semibold flex items-start gap-2 ${
                statusMsg.tone === 'ok'
                  ? 'bg-[#0F2E24] border-[#2C7A5B] text-[#88F5C1]'
                  : 'bg-[#35161B] border-[#9E3545] text-[#FECACA]'
              }`}
            >
              {statusMsg.tone === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}
        </div>
      )}
    </ModalDialog>
  );
}
