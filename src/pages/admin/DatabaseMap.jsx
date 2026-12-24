import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import "../../styles/insight.css";
import Icon from "../../components/common/Icon.jsx";
import { STORIES, TABLE_GROUPS } from "../../data/databaseStories.js";

const number = (value) => Number(value).toLocaleString("vi-VN");
const LABELS = Object.assign({}, ...TABLE_GROUPS.map(({ tables }) => tables));

/** Đường cong từ bảng này sang bảng kia; hai bảng cùng cột thì vòng ra bên phải. */
function curve(from, to) {
  if (from.column === to.column) {
    const x = Math.max(from.right, to.right);
    const reach = 18 + Math.min(34, Math.abs(from.y - to.y) / 6);
    return `M${from.right},${from.y} C${x + reach},${from.y} ${x + reach},${to.y} ${to.right},${to.y}`;
  }
  const [start, end] = from.x < to.x ? [from.right, to.left] : [from.left, to.right];
  const middle = (start + end) / 2;
  return `M${start},${from.y} C${middle},${from.y} ${middle},${to.y} ${end},${to.y}`;
}

function useNodePlaces(tables) {
  const mapRef = useRef(null);
  const [places, setPlaces] = useState({});
  const measure = useCallback(() => {
    const box = mapRef.current.getBoundingClientRect();
    setPlaces(Object.fromEntries([...mapRef.current.querySelectorAll("[data-table]")].map((node) => {
      const rect = node.getBoundingClientRect();
      const left = rect.left - box.left;
      return [node.dataset.table, { left, right: left + rect.width, x: left + rect.width / 2, y: rect.top - box.top + rect.height / 2, column: node.closest("[data-column]").dataset.column }];
    })));
  }, []);
  useLayoutEffect(() => {
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(mapRef.current);
    document.fonts?.ready.then(measure);
    return () => observer.disconnect();
  }, [measure, tables]);
  return [mapRef, places];
}

function StoryStep({ step, index, isActive, onHover }) {
  return (
    <li className="story-step" data-active={isActive || undefined} style={{ "--order": index }} onPointerEnter={() => onHover(step.table)} onPointerLeave={() => onHover("")}>
      <p><b>{index + 1}</b>{step.text}</p>
      <div className="story-row">
        <strong>{LABELS[step.table]}<code>{step.table}</code></strong>
        <dl>
          {Object.entries(step.row).map(([column, value]) => (
            <div key={column} data-pair={step.pair?.[column]}><dt>{column}</dt><dd>{value}</dd></div>
          ))}
        </dl>
      </div>
    </li>
  );
}

/** Bản đồ các bảng: chọn một việc hằng ngày ở quán thì những bảng tham gia sáng lên, kèm dòng ví dụ từng bước. */
export default function DatabaseMap({ tables }) {
  const [storyId, setStoryId] = useState(STORIES[0].id);
  const [picked, setPicked] = useState("");
  const [hovered, setHovered] = useState("");
  const [mapRef, places] = useNodePlaces(tables);
  const story = STORIES.find(({ id }) => id === storyId);

  const byName = useMemo(() => new Map(tables.map((table) => [table.name, table])), [tables]);
  const links = useMemo(() => tables.flatMap((table) => table.links.map((link) => ({ ...link, from: table.name }))), [tables]);
  const groups = useMemo(() => {
    const others = tables.filter(({ name }) => !LABELS[name]);
    const known = TABLE_GROUPS.map((group) => ({ ...group, names: Object.keys(group.tables).filter((name) => byName.has(name)) }));
    return others.length ? [...known, { column: 2, name: "Khác", tone: "site", names: others.map(({ name }) => name) }] : known;
  }, [byName, tables]);

  const inStory = new Map(story ? story.steps.map(({ table }, index) => [table, index + 1]) : []);
  const focus = hovered || picked;
  const isLit = (name) => (picked ? name === picked || links.some((link) => [link.from, link.table].includes(picked) && [link.from, link.table].includes(name)) : inStory.has(name));
  const isLinkLit = (link) => (picked ? [link.from, link.table].includes(picked) : inStory.has(link.table) && story.steps.some(({ table: name, pair }) => name === link.from && pair?.[link.column]));
  const table = byName.get(picked);

  function choose(id) {
    setStoryId(id);
    setPicked("");
  }

  return (
    <section className="panel db-map" aria-labelledby="ban-do-du-lieu">
      <header><h2 id="ban-do-du-lieu">Dữ liệu nối với nhau thế nào</h2><span>Chọn một việc để xem</span></header>
      <div className="story-tabs" role="group" aria-label="Việc hằng ngày">
        {STORIES.map(({ id, icon, title }) => (
          <button key={id} type="button" aria-pressed={!picked && storyId === id} onClick={() => choose(id)}><Icon name={icon} />{title}</button>
        ))}
      </div>

      <div className="map-field" ref={mapRef} data-picked={picked || undefined}>
        <svg aria-hidden="true">
          {links.map((link) => {
            const [from, to] = [places[link.from], places[link.table]];
            if (!from || !to) return null;
            return <path key={link.name} d={curve(from, to)} data-lit={isLinkLit(link) || undefined} data-focus={(focus && [link.from, link.table].includes(focus)) || undefined} />;
          })}
          {!picked && story.copies && places[story.copies[0]] && <path data-copy="" d={curve(...story.copies.map((name) => places[name]))} />}
        </svg>
        {[1, 2, 3].map((column) => (
          <div key={column} data-column={column}>
            {groups.filter((group) => group.column === column).map((group) => (
              <div className={`map-group is-${group.tone}`} key={group.name}>
                <h3>{group.name}</h3>
                {group.names.map((name) => (
                  <button key={name} type="button" data-table={name} data-lit={isLit(name) || undefined} data-focus={focus === name || undefined} aria-pressed={picked === name}
                    onPointerEnter={() => setHovered(name)} onPointerLeave={() => setHovered("")} onClick={() => setPicked(picked === name ? "" : name)}>
                    {!picked && inStory.has(name) && <b>{inStory.get(name)}</b>}
                    <span>{LABELS[name] ?? name}<code>{name}</code></span>
                    <small>{number(byName.get(name).rows)}</small>
                  </button>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>

      {table ? (
        <div className="map-detail" key={table.name}>
          <h3>{LABELS[table.name] ?? table.name} <code>{table.name}</code></h3>
          <p>{table.note}</p>
          <ul>
            {table.links.map((link) => <li key={link.name}><code>{link.column}</code> chỉ về một dòng trong <b>{LABELS[link.table] ?? link.table}</b></li>)}
            {links.filter((link) => link.table === table.name).map((link) => <li key={link.name}><b>{LABELS[link.from] ?? link.from}</b> chỉ về đây bằng cột <code>{link.column}</code></li>)}
            {table.links.length === 0 && links.every((link) => link.table !== table.name) && <li>Bảng này đứng riêng, không nối với bảng nào.</li>}
          </ul>
          <a className="button button-outline button-small" href={`#bang-${table.name}`} onClick={() => document.getElementById(`bang-${table.name}`)?.setAttribute("open", "")}>Xem các cột</a>
        </div>
      ) : (
        <div className="story" key={story.id}>
          <p className="story-lead"><Icon name={story.icon} />{story.lead}<small>Ví dụ minh hoạ, không phải dữ liệu thật</small></p>
          <ol>{story.steps.map((step, index) => <StoryStep key={step.table} step={step} index={index} isActive={hovered === step.table} onHover={setHovered} />)}</ol>
          <p className="story-key"><i data-pair="a" /><i data-pair="b" />Hai ô cùng màu là cùng một con số. Nhờ con số đó mà bảng này tìm được dòng bên bảng kia.{story.copies && " Nét chấm vàng là dữ liệu được chép sang, không nối lại."}</p>
        </div>
      )}
    </section>
  );
}
