const STEPS = ['需求沟通', '效果设计', '报价确认', '投产追踪'];

export default function Stepper({ step }: { step: number }) {
  return (
    <ol className="stepper" aria-label="项目进度">
      {STEPS.map((label, index) => (
        <li
          key={label}
          className={'step' + (index < step ? ' done' : index === step ? ' active' : '')}
          aria-current={index === step ? 'step' : undefined}
        >
          <span className="step-dot" aria-hidden="true">{index < step ? '✓' : index + 1}</span>
          <span>{label}</span>
        </li>
      ))}
    </ol>
  );
}
