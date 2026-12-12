import { Button, Tooltip } from 'antd';
import { ChevronRight, Infinity as InfinityIcon, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from 'react';
import { EFFORT_LABELS, orderedReasoningEfforts } from '../remote-chat/composer';
import type { Model } from './types';
import { useReasoningDrag } from './useReasoningDrag';
import styles from './ReasoningSlider.module.less';

interface ReasoningSliderProps {
  model?: Model;
  modelLabel: string;
  effort: string;
  recommended: string;
  translate: (key: string) => string;
  onChange: (effort: string) => void;
  onChoose: () => void;
  headingRef?: Ref<HTMLButtonElement>;
  speed?: ReactNode;
}

type EffortLabelProps = Pick<ReasoningSliderProps, 'effort' | 'translate'> & { unavailable?: boolean };

export function EffortLabel({ effort, translate, unavailable }: EffortLabelProps) {
  const label = effort === 'persistent' ? 'client.chat.persistentShort' : EFFORT_LABELS[effort];
  return <span className={styles.label} data-effort={unavailable ? undefined : effort}>
    {translate(label || effort)}
  </span>;
}

const NOTICE_MS = 3000;

function useQuotaNotice(effort: string) {
  const previous = useRef(effort);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (previous.current === effort) return;
    previous.current = effort;
    const show = effort === 'ultra' || effort === 'persistent';
    setVisible(show);
    if (!show) return;
    const timeout = window.setTimeout(() => setVisible(false), NOTICE_MS);
    return () => window.clearTimeout(timeout);
  }, [effort]);
  return visible;
}

function ReasoningSummary({ displayed, holding, notice, ...props }: ReasoningSliderProps & {
  displayed: string; holding: boolean; notice: boolean;
}) {
  const { translate, effort, recommended, modelLabel, headingRef, speed, onChoose, onChange } = props;
  const reset = translate('client.chat.resetToRecommendedReasoningEffort');
  const hint = holding ? 'client.chat.holdForPersistent' : 'client.chat.fasterQuotaUse';
  return <div className={styles.summary}>
    {speed && <span className={styles.speed}>{speed}</span>}
    <button ref={headingRef} type="button" className={styles.heading} onClick={onChoose}
      aria-label={translate('client.shared.chooseModel')}>
      <span className={styles.name}><EffortLabel effort={displayed} translate={translate} /></span>
      <span className={styles.model} aria-live="polite">
        {holding || notice ? translate(hint) : <>{modelLabel}<ChevronRight size={12} /></>}
      </span>
    </button>
    <Tooltip title={reset} styles={{ root: { maxWidth: 400 } }}>
      <Button type="text" size="small" className={styles.reset} icon={<RotateCcw size={14} />}
        disabled={!props.model || effort === recommended} aria-label={reset} onClick={() => onChange(recommended)} />
    </Tooltip>
  </div>;
}

export function ReasoningSlider(props: ReasoningSliderProps) {
  const { model, effort, recommended, translate, onChange } = props;
  const levels = orderedReasoningEfforts(model).map(level => level.reasoningEffort);
  const previous = useRef(recommended);
  const select = (next: string) => {
    if (effort !== 'persistent') previous.current = effort;
    if (next !== effort) onChange(next);
  };
  const drag = useReasoningDrag(levels, effort, select);
  const { preview, supportsPersistent, lastNormal, index, position } = drag;
  const displayed = preview ? levels[preview.index] : effort;
  const holding = !!preview?.holding;
  const notice = useQuotaNotice(effort);
  const toggle = () => {
    if (effort !== 'persistent') return select('persistent');
    const normal = levels.slice(0, -1);
    select(normal.includes(previous.current) ? previous.current : normal[lastNormal]);
  };
  return <div className={styles.panel} data-effort={displayed}>
    <ReasoningSummary {...props} displayed={displayed} holding={holding} notice={notice && !preview} />
    {levels.length ? <div className={styles.row} data-infinity={supportsPersistent || undefined}
      data-dragging={!!preview || undefined} data-holding={holding || undefined}
      style={{ '--progress': position } as CSSProperties} {...drag.handlers}>
      <input type="range" className={styles.slider} min={0} max={Math.max(1, levels.length - 1)}
        step={1} value={preview?.index ?? index} disabled={levels.length < 2}
        aria-label={translate('client.shared.reasoningEffort')}
        aria-valuetext={translate(EFFORT_LABELS[displayed] || displayed)}
        onChange={event => select(levels[event.target.valueAsNumber])} />
      <div className={styles.track} aria-hidden="true">
        <div className={styles.fill} />
        <div className={styles.stops}>
          {levels.slice(0, lastNormal + 1).map((level, i) =>
            <i key={level} data-filled={i <= position * lastNormal || undefined} />)}
        </div>
        <div className={styles.thumb} />
      </div>
      {supportsPersistent && <Tooltip title={translate(EFFORT_LABELS.persistent)} styles={{ root: { maxWidth: 400 } }}>
        <button className={styles.infinity} type="button" onClick={toggle} disabled={levels.length < 2}
          aria-pressed={effort === 'persistent'} aria-label={translate(EFFORT_LABELS.persistent)}>
          <InfinityIcon size="1.4em" strokeWidth={1.8} aria-hidden="true" />
        </button>
      </Tooltip>}
    </div> : <p className={styles.hint}>{translate('client.chat.thisModelDoesNotSupportAdjustableReasoningEffort')}</p>}
  </div>;
}
