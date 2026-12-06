const RagersLogo = ({
  className = '',
  isCollapsed = false,
}: {
  className?: string
  isCollapsed?: boolean
}) => {
  return (
    <div
      className={`flex items-center gap-2 ${isCollapsed ? 'justify-center' : 'justify-start pl-3'} ${className}`}
      aria-label="Ragers"
    >
      <img src="/ragers-network-mark.svg" alt="" className="h-8 w-8 shrink-0" />
      {!isCollapsed && (
        <span className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
          ragers
        </span>
      )}
    </div>
  )
}

export default RagersLogo
