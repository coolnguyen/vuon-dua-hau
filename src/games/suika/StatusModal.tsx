import { useEffect, useRef } from 'react';
import { ArrowLeftRight, Hand, Play, RotateCcw, Vibrate, X } from 'lucide-react';
import { FRUITS, SHAKE_CHARGE_SCORE_STEP } from './constants';
import { FruitIcon } from './FruitIcon';

export interface SuikaRunSummary {
  score: number;
  bestScore: number;
  isNewBest: boolean;
  highestTier: number;
  mergesCount: number;
  maxCombo: number;
  watermelonUnlocked: boolean;
}

export type PauseMode = 'paused' | 'help' | 'restart';

interface Props {
  mode: PauseMode | 'gameover';
  summary: SuikaRunSummary;
  onResume: () => void;
  onRestart: () => void;
  onConfirmRestart: () => void;
}

export function SuikaStatusModal({ mode, summary, onResume, onRestart, onConfirmRestart }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const over = mode === 'gameover';
  const confirm = mode === 'restart';
  const title = {
    paused: 'Tạm dừng',
    help: 'Cách chơi',
    restart: 'Chơi lại từ đầu?',
    gameover: summary.isNewBest ? 'Kỷ lục mới!' : 'Hộp đầy rồi!',
  }[mode];

  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  return (
    <dialog ref={dialog} className="panel modal" aria-labelledby="modal-title"
      onCancel={event => {
        event.preventDefault();
        if (!over) onResume();
      }}
      onClick={event => {
        if (over || event.target !== event.currentTarget) return;
        const box = event.currentTarget.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right ||
            event.clientY < box.top || event.clientY > box.bottom) onResume();
      }}>
      {!over && <button className="close" aria-label="Đóng" onClick={onResume}><X /></button>}
      <h2 id="modal-title">{title}</h2>
      {mode === 'help' ? (
        <div className="rules">
          <div className="example" aria-label="Hai quả anh đào ghép thành một quả dâu tây">
            <FruitIcon tier={0} size={46} /> + <FruitIcon tier={0} size={46} /> → <FruitIcon tier={1} size={60} />
          </div>
          <p>Ghép hai quả cùng loại để tạo quả lớn hơn. Hãy thử tạo một quả dưa hấu!</p>
          <p><Hand /> Di chuột rồi nhấp để thả. Trên màn hình cảm ứng, kéo để ngắm và nhấc tay để thả.</p>
          <p><ArrowLeftRight /> Đổi với quả tiếp theo một lần mỗi lượt.</p>
          <p><Vibrate /> Lắc hộp khi bị kẹt. Mỗi {SHAKE_CHARGE_SCORE_STEP} điểm, bạn nhận thêm một lượt lắc.</p>
          <p>Đừng để quả nằm trên vạch đỏ quá lâu, nếu không ván chơi sẽ kết thúc.</p>
          <p className="keys">← → Ngắm · Space Thả · C Đổi · S Lắc · P Dừng · M Âm thanh · R Chơi lại</p>
        </div>
      ) : confirm ? (
        <p>Ván hiện tại sẽ kết thúc. Kỷ lục của bạn vẫn được giữ lại.</p>
      ) : (
        <>
          <FruitIcon tier={summary.highestTier} size={82} />
          <p>{summary.watermelonUnlocked ? 'Bạn đã tạo được dưa hấu!' : 'Quả lớn nhất · ' + FRUITS[summary.highestTier].name}</p>
          <dl>
            <div><dt>Điểm</dt><dd>{summary.score.toLocaleString('vi-VN')}</dd></div>
            <div><dt>Kỷ lục</dt><dd>{summary.bestScore.toLocaleString('vi-VN')}</dd></div>
            <div><dt>Lần ghép</dt><dd>{summary.mergesCount}</dd></div>
          </dl>
        </>
      )}
      <div className="modal-actions">
        {!over && <button className="action green" onClick={onResume}><Play size={18} fill="currentColor" />{confirm ? 'Giữ ván hiện tại' : 'Tiếp tục chơi'}</button>}
        {mode !== 'help' && <button className={'action ' + (over ? 'green' : 'gold')} onClick={mode === 'paused' ? onConfirmRestart : onRestart}>
          <RotateCcw size={18} />{confirm ? 'Bắt đầu ván mới' : 'Chơi lại'}
        </button>}
      </div>
    </dialog>
  );
}
