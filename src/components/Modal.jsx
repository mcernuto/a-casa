import { useEffect, useRef } from 'react';
import { Icon } from './Icons.jsx';
export function Modal({ title, children, onClose }) {
  const ref = useRef();
  useEffect(() => {
    const dialog = ref.current; dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} onCancel={event => { if (onClose) onClose(); else event.preventDefault(); }} aria-labelledby="dialog-title"><div className="dialog-heading"><h2 id="dialog-title">{title}</h2>{onClose && <button className="icon-button" aria-label="Chiudi" onClick={onClose}><Icon name="close"/></button>}</div>{children}</dialog>;
}
