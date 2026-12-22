import './loginAvatar.css';
import { useId } from 'react';
import type { CSSProperties } from 'react';

type Props = {
  covering: boolean;
  watching: boolean;
  gaze: number;
  angry?: boolean;
  happy?: boolean;
};

// Original cat artwork. The face, tail and paws animate independently of the form.
export default function LoginAvatar({
  covering,
  watching,
  gaze,
  angry = false,
  happy = false,
}: Props) {
  const clip = useId();
  const style = {
    '--avatar-look-x': watching && !angry ? gaze : 0,
    '--avatar-look-y': watching && !angry ? 5 : 0,
  } as CSSProperties;
  return (
    <div
      className="login-avatar"
      data-character="cat"
      data-covering={covering && !angry}
      data-watching={watching && !angry}
      data-angry={angry}
      data-happy={happy}
      style={style}
      aria-hidden="true"
    >
      <svg viewBox="0 0 240 240" fill="none" focusable="false">
        <defs>
          <clipPath id={clip}>
            <circle cx="120" cy="120" r="108" />
          </clipPath>
        </defs>
        <g clipPath={`url(#${clip})`}>
          <circle cx="120" cy="120" r="108" fill="#dbeafe" />
          <circle cx="62" cy="65" r="14" fill="#eff6ff" />
          <circle cx="181" cy="89" r="6" fill="#eff6ff" />
          <path
            className="login-avatar-tail"
            d="M174 231c43-5 47-27 37-45-5-10-17-8-18 1-1 8 13 20-19 25"
            fill="#f6bc77"
            stroke="#76533e"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <g className="login-avatar-body">
            <path
              d="M49 246v-31c0-35 23-60 71-60s71 25 71 60v31Z"
              fill="#f7c68a"
              stroke="#76533e"
              strokeWidth="2.5"
            />
            <ellipse cx="120" cy="226" rx="40" ry="44" fill="#fff3df" />
            <path d="M89 171q31 17 62 0" stroke="#c56b3c" strokeWidth="7" strokeLinecap="round" />
            <circle cx="120" cy="183" r="6" fill="#f4d281" stroke="#76533e" strokeWidth="2" />
            <path d="M120 184v3" stroke="#76533e" strokeWidth="2" strokeLinecap="round" />
          </g>
          <g className="login-avatar-head">
            <g className="login-avatar-ear login-avatar-ear-left">
              <path
                d="m59 102-5-58q0-8 7-3l39 35Z"
                fill="#f7c68a"
                stroke="#76533e"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              <path d="m65 59 5 29 17-12Z" fill="#e9a6a0" />
            </g>
            <g className="login-avatar-ear login-avatar-ear-right">
              <path
                d="m181 102 5-58q0-8-7-3l-39 35Z"
                fill="#f7c68a"
                stroke="#76533e"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              <path d="m175 59-5 29-17-12Z" fill="#e9a6a0" />
            </g>
            <path
              d="M57 109c3-27 25-44 63-44s60 17 63 44l7 10-9 4 6 10-9 4c-9 24-29 37-58 37s-49-13-58-37l-9-4 6-10-9-4Z"
              fill="#fbd7a5"
              stroke="#76533e"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <path
              d="m106 75 5 12m9-15v13m14-10-5 12"
              stroke="#e5a565"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <path
              d="m65 111 12 5m-13 8 12 3m99-16-12 5m13 8-12 3"
              stroke="#e5a565"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <ellipse cx="120" cy="143" rx="32" ry="22" fill="#fff3df" />
            <path
              className="login-avatar-brows"
              d={angry ? 'm89 99 18 8m26 0 18-8' : 'm92 102 12-2m32 0 12 2'}
              stroke="#76533e"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <g className="login-avatar-eyes">
              {happy ? <path d="M90 119q9-12 18 0m24 0q9-12 18 0" stroke="#614536" strokeWidth="4" strokeLinecap="round" /> : <g className="login-avatar-pupils">
                <ellipse cx="99" cy="117" rx="6" ry={angry ? 4 : 8} fill="#614536" />
                <ellipse cx="141" cy="117" rx="6" ry={angry ? 4 : 8} fill="#614536" />
                <ellipse cx="101" cy="114" rx="1.8" ry="2.3" fill="white" />
                <ellipse cx="143" cy="114" rx="1.8" ry="2.3" fill="white" />
              </g>}
            </g>
            <ellipse cx="83" cy="138" rx="9" ry="4" fill={angry ? '#e58e80' : '#efb3a2'} />
            <ellipse cx="157" cy="138" rx="9" ry="4" fill={angry ? '#e58e80' : '#efb3a2'} />
            <path
              d="M113 134q7-3 14 0c0 4-5 8-7 8s-7-4-7-8Z"
              fill="#cf8585"
              stroke="#76533e"
              strokeWidth="1.8"
            />
            <path
              className="login-avatar-smile"
              d={angry ? 'M107 155q13-16 26 0' : 'M120 142v6m-11-1q5 9 11 1 6 8 11-1'}
              stroke="#614536"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
            {angry && (
              <path
                className="login-avatar-anger-mark"
                d="M164 72v5q0 3-3 3h-5m20-8v5q0 3 3 3h5m-20 12v-5q0-3-3-3h-5m20 8v-5q0-3 3-3h5"
                stroke="#c76c64"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            )}
            <path
              d="m81 137-28-5m27 13H50m32 6-27 8m104-22 28-5m-27 13h30m-32 6 27 8"
              stroke="#76533e"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </g>
          <g className="login-avatar-arm login-avatar-arm-left">
            <CatPaw />
          </g>
          <g className="login-avatar-arm login-avatar-arm-right">
            <g transform="translate(240 0) scale(-1 1)">
              <CatPaw withGesture />
            </g>
          </g>
        </g>
        <circle cx="120" cy="120" r="108" stroke="#76533e" strokeWidth="2.5" />
      </svg>
    </div>
  );
}

function CatPaw({ withGesture = false }: { withGesture?: boolean }) {
  return (
    <g stroke="#76533e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path
        d="M28 195c-1-28 11-39 25-55l21-23 1-10q1-10 10-9 6-11 14-4 10-3 14 6 9 3 7 13l-4 22q-2 13-15 15l-20 1-23 45Z"
        fill="#f8c789"
      />
      <path d="m45 161 10 5m-16 6 10 5" stroke="#e5a565" strokeWidth="4" />
      {withGesture && (
        <g className="login-avatar-finger">
          <path d="M88 108V65c0-12 18-12 18 0v43" fill="#f8c789" />
          <ellipse cx="97" cy="69" rx="4.5" ry="6" fill="#e9a09d" stroke="none" />
          <path d="M93 89h8" stroke="#e5a565" strokeWidth="2" />
        </g>
      )}
      <g fill="#e9a09d" stroke="none">
        <ellipse cx="97" cy="130" rx="11" ry="9" />
        <ellipse cx="83" cy="113" rx="4" ry="5" transform="rotate(-20 83 113)" />
        <ellipse className="login-avatar-middle-pad" cx="96" cy="105" rx="4" ry="5" />
        <ellipse cx="109" cy="112" rx="4" ry="5" transform="rotate(20 109 112)" />
      </g>
    </g>
  );
}
