const steps = ['提交询价', '内部核价', '收到报价', '客户回复'];
export default function Stepper({ step }: { step: number }) {
  return <ol className="stepper" aria-label="询价进度">
    {steps.map((label, index) => (
      <li key={label} className={'step' + (index < step ? ' done' : index === step ? ' active' : '')}
        aria-current={index === step ? 'step' : undefined}>
        <span className="step-dot" aria-hidden="true">{index < step ? '✓' : index + 1}</span>
        <span>{label}</span>
      </li>
    ))}
  </ol>;
}
