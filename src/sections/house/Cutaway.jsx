// Căn nhà cắt dọc, nhìn từ bên hông: tầng 2 tường gạch, tầng 1 tường gỗ, bên phải là phố. Khung vẽ 1200 × 660.
// Đồ đạc vẽ theo ảnh chụp thật ở quán.
const range = (count) => Array.from({ length: count }, (_, index) => index);

/** Vùng của từng chỗ ngồi: [x, y, rộng, cao]; dot là chỗ đặt nút bấm. */
export const ZONES = {
  bar: { box: [376, 346, 288, 262], dot: [638, 474] },
  high: { box: [694, 346, 218, 262], dot: [866, 470] },
  sofa: { box: [312, 104, 250, 212], dot: [401, 180] },
  blossom: { box: [588, 54, 552, 262], dot: [768, 108] },
};

const Stool = ({ x, y = 606, h = 52 }) => <path className="stool" d={`M${x - 14} ${y - h}H${x + 14}M${x} ${y - h}V${y - 14}M${x - 10} ${y}L${x} ${y - 14}L${x + 10} ${y}`} />;
const Chair = ({ x, flip = 1 }) => <path className="chair" d={`M${x} 312L${x + 24 * flip} 262M${x + 26 * flip} 312L${x + 2 * flip} 262M${x - 2 * flip} 272H${x + 28 * flip}M${x - 2 * flip} 272L${x - 8 * flip} 222`} />;
const Pendant = ({ x, y, drop }) => <g className="pendant"><path d={`M${x} ${y}V${y + drop}`} /><path className="shade" d={`M${x - 16} ${y + drop + 14}Q${x - 14} ${y + drop - 4} ${x} ${y + drop - 4}Q${x + 14} ${y + drop - 4} ${x + 16} ${y + drop + 14}Z`} /><circle className="lamp" cx={x} cy={y + drop + 16} r="6" /></g>;
const Doll = ({ x }) => <g><circle className="doll-red" cx={x} cy="430" r="12" /><circle className="doll-white" cx={x} cy="411" r="8.5" /><circle className="doll-skin" cx={x} cy="412" r="5.5" /></g>;
const Leaves = ({ x, y, s = 1 }) => <g className="leaves" transform={`translate(${x} ${y}) scale(${s})`}><path d="M0 -30C-30 -36 -40 -62 -36 -82C-18 -74 -4 -54 0 -30ZM0 -30C30 -36 40 -62 36 -82C18 -74 4 -54 0 -30ZM0 -30C-14 -54 -10 -88 0 -104C10 -88 14 -54 0 -30Z" /><path className="pot" d="M-20 -32H20L15 0H-15Z" /></g>;

export default function Cutaway({ chosen }) {
  return (
    <svg className="cutaway-house" viewBox="0 0 1200 660" width="1200" height="660" aria-hidden="true" focusable="false">
      <rect className="ground" x="-200" y="612" width="1600" height="80" />
      {/* Mái, sàn, tường */}
      <g className="tank"><path d="M182 26V12M238 26V12" /><rect x="170" y="-26" width="80" height="40" rx="19" /></g>
      <rect className="room-two" x="70" y="40" width="920" height="278" />
      <path className="mortar" d={range(11).map((row) => `M70 ${64 + row * 24}H990`).join("") + range(12).map((row) => range(20).map((step) => `M${94 + step * 48 - (row % 2) * 24} ${40 + row * 24}V${Math.min(318, 64 + row * 24)}`).join("")).join("")} />
      <rect className="room-one" x="70" y="332" width="920" height="280" />
      <path className="wood-lines" d={range(25).map((step) => `M${106 + step * 36} 332V612`).join("")} />
      <rect className="slab" x="50" y="24" width="960" height="18" rx="2" />
      <rect className="slab" x="50" y="318" width="1096" height="16" rx="2" />
      <rect className="floor-red" x="196" y="308" width="794" height="10" />
      <rect className="floor-oak" x="70" y="602" width="920" height="10" />
      <rect className="column" x="50" y="40" width="20" height="572" />

      {/* Cầu thang gỗ bên trái, nối hai tầng */}
      <path className="stair" d={`M312 612${range(9).map((step) => `V${581 - step * 31}H${312 - (step + 1) * 23}`).join("")}V612Z`} />
      <path className="tread" d={range(9).map((step) => `M${312 - step * 23 + 4} ${581 - step * 31}H${312 - (step + 1) * 23}`).join("")} />
      <path className="iron" d={`M196 250H88M196 250V308M160 250V318M124 250V318M88 250V318`} />

      {/* Tầng 2 */}
      <path className="fan" d="M250 96m-26 0a26 26 0 1 0 52 0a26 26 0 1 0 -52 0M250 96L232 82M250 96L270 84M250 96L250 118M276 96H292V70" />
      <Pendant x={437} y={42} drop={52} />
      <g className="sofa"><rect x="326" y="210" width="150" height="98" rx="12" /><rect className="sofa-seat" x="326" y="262" width="164" height="46" rx="10" /><path d="M376 214V262M426 214V262" /></g>
      <path className="table" d="M500 252H560M530 252V308M512 308H548" />
      <path className="cup-small" d="M516 238H530L527 251H519ZM536 240H547L545 251H538Z" />
      <path className="trunk" d="M650 308C642 262 656 224 648 178M650 236C666 208 688 196 698 170M648 220C630 196 612 190 602 166" />
      <g className="blossoms">{[[600, 142, 28], [632, 116, 34], [672, 108, 34], [706, 128, 30], [738, 156, 22], [576, 166, 20], [650, 146, 30], [692, 160, 24], [618, 170, 20]].map(([x, y, r]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />)}</g>
      <path className="table" d="M796 250H868M832 250V308M812 308H852" />
      <Chair x={764} /><Chair x={902} flip={-1} />
      <g className="slide-door"><rect x="936" y="120" width="54" height="198" /><path d="M963 120V318M936 170H990" /></g>
      {/* Ban công có quầy tựa */}
      <path className="iron" d={`M990 238H1140${range(8).map((step) => `M${996 + step * 20} 238V318`).join("")}M1140 238V318`} />
      <rect className="ledge" x="1040" y="222" width="104" height="13" rx="3" />
      <Stool x={1056} y={318} h={48} />
      <Leaves x={1112} y={222} s={0.5} />

      {/* Tầng 1 */}
      <g className="fridge"><rect x="322" y="438" width="52" height="164" rx="4" /><rect className="fridge-top" x="322" y="438" width="52" height="22" rx="4" /><circle cx="336" cy="486" r="6" /><circle cx="351" cy="486" r="6" /><circle cx="362" cy="520" r="6" /><circle cx="340" cy="520" r="7" /><path d="M326 500H370M326 534H370" /></g>
      <g className="cubby-small"><rect x="412" y="384" width="196" height="60" rx="3" /><path d="M461 384V444M510 384V444M559 384V444" /><rect className="tin" x="424" y="404" width="25" height="36" rx="3" /><rect className="tin" x="571" y="404" width="25" height="36" rx="3" /><Doll x={485.5} /><Doll x={534.5} /></g>
      <Pendant x={640} y={334} drop={42} /><Pendant x={803} y={334} drop={58} />
      <g className="machines"><path d="M434 512V486H426L440 462H458L472 486H464V512Z" /><rect x="494" y="472" width="48" height="40" rx="4" /><path className="machine-line" d="M502 486H534M510 498V508M526 498V508" /><path d="M572 512L576 478H598L602 512Z" /></g>
      <rect className="bar-body" x="396" y="522" width="236" height="80" /><path className="bar-lines" d="M396 542H632M396 562H632M396 582H632" />
      <rect className="bar-top" x="384" y="510" width="260" height="13" rx="3" />
      <Stool x={432} h={48} /><Stool x={490} h={48} /><Stool x={548} h={48} /><Stool x={606} h={48} />
      <path className="table" d="M736 532H870M803 532V606M776 606H830" />
      <path className="cup-small" d="M778 515H794L791 531H781ZM812 518H825L823 531H814Z" />
      <Stool x={722} /><Stool x={760} /><Stool x={846} /><Stool x={884} />
      <Leaves x={928} y={606} s={0.86} />
      <g className="slide-door"><rect x="958" y="420" width="32" height="192" /><path d="M974 420V612" /></g>

      {/* Biển gỗ và dây đèn phía mặt phố */}
      <rect className="sign-side" x="990" y="334" width="150" height="56" rx="3" /><text className="sign-side-text" x="1065" y="373">448</text>
      <path className="wire" d="M990 394Q1066 420 1140 394" />
      <g className="bulbs">{[1008, 1034, 1066, 1098, 1124].map((x, index) => <g key={x} style={{ "--i": index }}><circle className="halo" cx={x} cy={[404, 411, 414, 411, 403][index]} r="13" /><circle className="bulb" cx={x} cy={[403, 410, 413, 410, 402][index]} r="4.6" /></g>)}</g>
      <Leaves x={1040} y={624} s={1.05} /><Leaves x={1092} y={630} s={0.8} />

      {/* Chọn chỗ nào thì chỗ đó lên đèn, phần còn lại dịu xuống */}
      {Object.entries(ZONES).map(([key, { box: [x, y, width, height] }]) => (
        <g key={key} className="zone" data-on={chosen === key || undefined}>
          <path className="zone-dim" fillRule="evenodd" d={`M50 24H1146V318H1140V334H990V612H50ZM${x + 16} ${y}H${x + width - 16}Q${x + width} ${y} ${x + width} ${y + 16}V${y + height}H${x}V${y + 16}Q${x} ${y} ${x + 16} ${y}Z`} />
          <rect className="zone-light" x={x} y={y} width={width} height={height} rx="16" />
        </g>
      ))}
    </svg>
  );
}
