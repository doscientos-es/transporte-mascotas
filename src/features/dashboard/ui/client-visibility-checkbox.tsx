export function ClientVisibilityCheckbox({
  id,
  checked,
  disabled,
  onChange,
}: {
  id: string
  checked: boolean
  disabled: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="meeting-point-visibility" htmlFor={id} aria-labelledby={id + '-label'}>
      <input
        id={id}
        type="checkbox"
        aria-labelledby={id + '-label'}
        aria-describedby={id + '-hint'}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
      <span>
        <strong id={id + '-label'}>Visible para el cliente</strong>
        <small id={id + '-hint'}>
          Desmárcalo para ocultar el punto en el portal y en los avisos a clientes.
        </small>
      </span>
    </label>
  )
}
