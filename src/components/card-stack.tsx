/** Ilustração decorativa da coleção vazia, sem depender de imagens do catálogo. */
export function CardStack() {
  return (
    <svg aria-hidden viewBox="0 0 200 132" className="mx-auto w-44" fill="none">
      <ellipse cx="100" cy="122" rx="65" ry="5" className="fill-brand-dark-teal/10" />
      <g strokeWidth="3" strokeLinejoin="round" className="stroke-brand-dark-teal">
        <g transform="rotate(-22 94 101)">
          <rect x="40" y="24" width="66" height="88" rx="8" className="fill-brand-tangerine" />
          <rect x="46" y="30" width="54" height="76" rx="4" strokeWidth="1.5" />
        </g>
        <g transform="rotate(22 106 101)">
          <rect
            x="94"
            y="24"
            width="66"
            height="88"
            rx="8"
            className="fill-brand-aquamarine"
          />
          <rect x="100" y="30" width="54" height="76" rx="4" strokeWidth="1.5" />
        </g>
        <rect x="63" y="12" width="74" height="104" rx="9" className="fill-brand-off-white" />
        <rect x="69" y="18" width="62" height="92" rx="5" className="fill-brand-teal" />
        <path
          d="M100 28 124 64 100 100 76 64Z"
          className="stroke-brand-aquamarine"
          strokeWidth="1.5"
        />
        <path d="m100 41 6 17 15 6-15 6-6 17-6-17-15-6 15-6Z" className="fill-brand-amber" />
      </g>
      <path
        d="M24 17v14m-7-7h14m140 74v16m-8-8h16"
        strokeWidth="4"
        strokeLinecap="round"
        className="stroke-brand-tangerine"
      />
      <circle cx="178" cy="31" r="4" className="fill-brand-teal" />
    </svg>
  );
}
