import imgNavThumbnails from '../assets/figma/nav_thumbnails.png';

const LABEL_W = 98;
const LABEL_H = 66;

const NAV_ITEMS = [
  {
    id: 'house',
    label: '小屋',
    card: { left: 59, top: 2003, width: 204, height: 192 },
    imgStyle: { height: '415.14%', left: '-23.1%', top: '-85.68%', width: '259.9%' },
    labelCenter: { x: 160, y: 2228 },
  },
  {
    id: 'ramble',
    label: '碎碎念',
    card: { left: 311, top: 2016, width: 205, height: 192 },
    imgStyle: { height: '415.14%', left: '-140.76%', top: '-93.77%', width: '259.9%' },
    labelCenter: { x: 414, y: 2227 },
  },
  {
    id: 'diary',
    label: '日記',
    card: { left: 564, top: 2016, width: 205, height: 192 },
    imgStyle: { height: '415.14%', left: '-23.1%', top: '-230.75%', width: '259.9%' },
    labelCenter: { x: 667, y: 2227 },
  },
  {
    id: 'flower',
    label: '花牆',
    card: { left: 817, top: 2016, width: 204, height: 192 },
    imgStyle: { height: '415.14%', left: '-143.85%', top: '-231.3%', width: '259.9%' },
    labelCenter: { x: 919, y: 2227 },
  },
];

export default function BottomNav({ activeTab, onTabChange }) {
  return (
    <>
      {/* Bottom nav background panel */}
      <div
        className="absolute left-0 bg-[#ffedd3] border-[3px] border-[#573127] border-solid rounded-tl-[98px] rounded-tr-[98px]"
        style={{ top: 1988, width: 1080, height: 412 }}
      />

      {/* Nav items */}
      {NAV_ITEMS.map((item) => (
        <div key={item.id}>
          {/* drop-shadow wrapper — sits outside overflow:hidden so shadow isn't clipped */}
          <div
            className="absolute"
            style={{ ...item.card, filter: 'drop-shadow(5px 8px 10px rgba(0,0,0,0.25))' }}
          >
            <button
              className="absolute inset-0 overflow-hidden cursor-pointer bg-transparent border-0 p-0"
              onClick={() => onTabChange?.(item.id)}
              aria-label={item.label}
              aria-pressed={activeTab === item.id}
            >
              <img
                src={imgNavThumbnails}
                alt=""
                className="absolute max-w-none pointer-events-none"
                style={item.imgStyle}
              />
            </button>
          </div>

          {/* Label */}
          <div
            className="absolute flex flex-col items-center justify-center text-center text-[#573127] font-medium pointer-events-none"
            style={{
              left: item.labelCenter.x - LABEL_W / 2,
              top: item.labelCenter.y - LABEL_H / 2,
              width: LABEL_W,
              height: LABEL_H,
              fontFamily: "'Noto Sans TC', sans-serif",
              fontSize: 32,
            }}
          >
            <p className="m-0">{item.label}</p>
          </div>
        </div>
      ))}
    </>
  );
}
