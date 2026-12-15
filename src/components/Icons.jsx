export function Icon({ name, ...props }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    {name === 'home' && <><path d="m3 10 9-8 9 8v11H14v-8h-4v8H3Z"/></>}
    {name === 'bell' && <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></>}
    {name === 'calendar' && <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6m10-6v6M3 11h18"/></>}
    {name === 'left' && <path d="m15 4-8 8 8 8"/>}
    {name === 'right' && <path d="m9 4 8 8-8 8"/>}
    {name === 'down' && <path d="m5 9 7 7 7-7"/>}
    {name === 'close' && <path d="m6 6 12 12M6 18 18 6"/>}
  </svg>;
}
