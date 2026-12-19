import { useRef, useEffect, useState } from 'react';
import BottomNav from '../components/BottomNav';
import IconButton from '../components/IconButton';
import imgBgRoom2 from '../assets/figma/bg_room2.png';
import imgCharacterDefault from '../assets/figma/character_default.png';
import imgActionArea from '../assets/figma/action_area.png';

const DESIGN_W = 1080;
const DESIGN_H = 2400;

const headerStyle = {
  fontFamily: "'Noto Sans TC', sans-serif",
  fontSize: 36,
  letterSpacing: 5,
  lineHeight: '60px',
};

export default function HomePage() {
  const wrapperRef = useRef(null);
  const [scale, setScale] = useState(390 / DESIGN_W);
  const [activeTab, setActiveTab] = useState('house');

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      setScale(entry.contentRect.width / DESIGN_W);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={wrapperRef}
      className="relative mx-auto overflow-hidden"
      style={{ width: '100%', maxWidth: 430, height: scale * DESIGN_H }}
    >
      {/* Design canvas: original 1080×2400 scaled to fit container */}
      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{ width: DESIGN_W, height: DESIGN_H, transform: `scale(${scale})` }}
      >
        {/* Room background */}
        <div className="absolute h-[2399px] left-0 top-0 w-[1079px]">
          <img
            src={imgBgRoom2}
            alt=""
            className="absolute inset-0 size-full object-bottom pointer-events-none max-w-none"
          />
        </div>

        {/* Character — semi-transparent, floating in room center */}
        <div
          className="absolute opacity-70"
          style={{ inset: '29.17% 18.06% 41.13% 18.06%' }}
        >
          <img
            src={imgCharacterDefault}
            alt="小生物"
            className="absolute inset-0 size-full object-bottom pointer-events-none"
          />
        </div>

        {/* Header texts — top left */}
        <div className="absolute" style={{ left: 55, top: 208 }}>
          <p className="m-0 text-[#573127] font-medium whitespace-nowrap" style={headerStyle}>
            小生物
          </p>
          <p className="m-0 text-[#573127] font-medium whitespace-nowrap" style={headerStyle}>
            5/12 Mon
          </p>
          <p className="m-0 text-[#573127] font-medium whitespace-nowrap" style={headerStyle}>
            今天也慢慢來就好
          </p>
        </div>

        {/* Settings icon button — top right */}
        <div className="absolute" style={{ left: 919, top: 226 }}>
          <IconButton label="設定" icon="settings" />
        </div>

        {/* Camera icon button — top right, below settings */}
        <div className="absolute" style={{ left: 919, top: 364 }}>
          <IconButton label="相機" icon="camera" />
        </div>

        {/* Notification button (envelope + heart) — bottom right mid-screen */}
        <div
          className="absolute"
          style={{ left: 847, top: 1585, width: 193, height: 179, filter: 'drop-shadow(0px 5px 10px rgba(0,0,0,0.25))' }}
        >
          <button
            className="absolute inset-0 overflow-hidden cursor-pointer bg-transparent border-0 p-0"
            aria-label="通知"
          >
            <img
              src={imgActionArea}
              alt=""
              className="absolute max-w-none pointer-events-none"
              style={{ height: '347.12%', left: '-294.39%', top: '-117.63%', width: '481.5%' }}
            />
          </button>
        </div>

        {/* Navigation pill (rabbit/breadcrumb) — bottom right */}
        <div
          className="absolute"
          style={{ left: 729, top: 1796, width: 311, height: 144, filter: 'drop-shadow(0px 4px 10px rgba(0,0,0,0.25))' }}
        >
          <button
            className="absolute inset-0 overflow-hidden cursor-pointer bg-transparent border-0 p-0"
            aria-label="導覽選單"
          >
            <img
              src={imgActionArea}
              alt=""
              className="absolute max-w-none pointer-events-none"
              style={{ height: '430.25%', left: '-49.12%', top: '-161.34%', width: '299.42%' }}
            />
          </button>
        </div>

        {/* Bottom navigation bar */}
        <BottomNav activeTab={activeTab} onTabChange={setActiveTab} />
      </div>
    </div>
  );
}
