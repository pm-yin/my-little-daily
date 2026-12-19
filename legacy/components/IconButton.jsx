import imgEllipse from '../assets/figma/ellipse_button_bg.svg';

function SettingsIcon() {
  return (
    <svg width="48" height="48" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#573127"
        d="M12 15.5A3.5 3.5 0 0 1 8.5 12 3.5 3.5 0 0 1 12 8.5a3.5 3.5 0 0 1 3.5 3.5 3.5 3.5 0 0 1-3.5 3.5m7.43-2.92c.04-.3.07-.62.07-.94s-.03-.63-.07-.93l2.04-1.6c.18-.14.22-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.4.96c-.5-.38-1.04-.7-1.63-.94l-.36-2.55C14.81 3.17 14.6 3 14.4 3H9.6c-.24 0-.43.17-.47.41l-.36 2.55c-.59.24-1.13.56-1.63.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 9.48c-.12.2-.07.47.12.61l2.03 1.6c-.04.3-.07.62-.07.94s.03.63.07.93l-2.03 1.6c-.18.14-.23.41-.12.61l1.93 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.04.7 1.63.94l.36 2.55c.04.24.23.41.47.41h4.8c.24 0 .44-.17.47-.41l.36-2.55c.59-.24 1.13-.56 1.63-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.03-1.6z"
      />
    </svg>
  );
}

function CameraIcon() {
  return (
    <svg width="48" height="48" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#573127"
        d="M4 4h3l2-2h6l2 2h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2m8 3a5 5 0 0 0-5 5 5 5 0 0 0 5 5 5 5 0 0 0 5-5 5 5 0 0 0-5-5m0 2a3 3 0 0 1 3 3 3 3 0 0 1-3 3 3 3 0 0 1-3-3 3 3 0 0 1 3-3z"
      />
    </svg>
  );
}

export default function IconButton({ icon, label }) {
  return (
    <button
      aria-label={label}
      className="relative flex items-center justify-center cursor-pointer bg-transparent border-0 p-0"
      style={{ width: 102, height: 102 }}
    >
      <div
        className="absolute pointer-events-none"
        style={{ top: '-5.88%', right: '-9.8%', bottom: '-13.73%', left: '-9.8%' }}
      >
        <img src={imgEllipse} alt="" className="block w-full h-full" />
      </div>
      <span className="relative z-10">
        {icon === 'settings' ? <SettingsIcon /> : <CameraIcon />}
      </span>
    </button>
  );
}
