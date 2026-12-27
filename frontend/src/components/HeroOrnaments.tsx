export function HeroOrnaments() {
    return (
        <>
            <HeroOrnamentBand className="hero-ornament-top" patternId="hero-ornament-pattern-top" />
            <HeroOrnamentBand className="hero-ornament-bottom" patternId="hero-ornament-pattern-bottom" />
        </>
    )
}

function HeroOrnamentBand({ className, patternId }: { className: string; patternId: string }) {
    return (
        <svg className={`hero-ornament ${className}`} width="100%" height="210" aria-hidden="true" focusable="false">
            <defs>
                <pattern id={patternId} width="1440" height="210" patternUnits="userSpaceOnUse">
                    <path className="orn-faint" d="M 0 206 C 240 186 480 226 720 206 S 1200 186 1440 206" />
                    <path className="orn-dot" d="M 0 192 C 240 172 480 212 720 192 S 1200 172 1440 192" />

                    <g>
                        {[70, 310, 550, 790, 1030, 1270].map((x, i) => (
                            <g key={x} transform={`translate(${x} ${42 + (i % 3) * 32})`}>
                                <circle className="orn-faint" cx="0" cy="0" r="14" />
                                <path className="orn-line" d="M -7 0 H 7 M 0 -7 V 7" />
                                <circle className="orn-fill-strong" cx="0" cy="0" r="2.5" />
                            </g>
                        ))}
                    </g>

                    <g transform="translate(0 0)">
                        <path className="orn-line" d="M -20 132 C 40 72 90 72 140 122 S 230 172 280 112" />
                        <path className="orn-faint" d="M -20 147 C 50 97 100 97 155 137 S 240 187 290 127" />
                        <path className="orn-dot" d="M -10 162 C 60 112 110 112 165 152 S 245 197 295 142" />
                        <circle className="orn-line" cx="70" cy="82" r="46" />
                        <circle className="orn-faint" cx="70" cy="82" r="34" />
                        <circle className="orn-dash" cx="70" cy="82" r="22" />
                        <path className="orn-faint" d="M 70 26 V 138 M 14 82 H 126" />
                        <path className="orn-fill" d="M 150 42 L 200 72 L 170 117 Z" />
                        <path className="orn-line" d="M 150 42 L 200 72 L 170 117 Z" />
                        <path className="orn-fill-strong" d="M 210 92 L 245 62 L 240 127 Z" />
                        <path className="orn-line" d="M 210 92 L 245 62 L 240 127 Z" />
                    </g>

                    <g transform="translate(240 0)">
                        {Array.from({ length: 14 }).map((_, i) => (
                            <line
                                key={i}
                                className="orn-faint"
                                x1={10 + i * 8}
                                y1={140 - (i % 5) * 10}
                                x2={10 + i * 8}
                                y2={170 + (i % 3) * 6}
                            />
                        ))}
                        <ellipse className="orn-line" cx="130" cy="86" rx="62" ry="34" />
                        <ellipse className="orn-faint" cx="130" cy="86" rx="44" ry="22" />
                        <circle className="orn-line" cx="130" cy="86" r="15" />
                        <circle className="orn-fill-strong" cx="130" cy="86" r="8" />
                        <path className="orn-dot" d="M 68 86 C 95 56 165 56 192 86 C 165 116 95 116 68 86" />
                        <path className="orn-faint" d="M 130 36 V 21 M 130 151 V 136 M 55 86 H 35 M 225 86 H 205 M 80 51 L 68 39 M 180 121 L 192 133" />
                        <path className="orn-line" d="M 30 42 A 100 100 0 0 1 230 42" />
                        <path className="orn-faint" d="M 15 57 A 120 120 0 0 1 245 57" />
                    </g>

                    <g transform="translate(480 0)">
                        <path className="orn-faint" d="M 10 152 L 50 102 L 90 152 L 130 102 L 170 152 L 210 102 L 250 152" />
                        <path className="orn-faint" d="M 10 152 H 250 M 50 102 H 210" />
                        <path className="orn-dot" d="M 10 152 L 50 102 L 90 152 L 130 102 L 170 152 L 210 102 L 250 152" />
                        <path className="orn-line" d="M 130 42 L 180 87 L 130 132 L 80 87 Z" />
                        <path className="orn-faint" d="M 130 57 L 165 87 L 130 117 L 95 87 Z" />
                        <path className="orn-fill" d="M 130 72 L 150 87 L 130 102 L 110 87 Z" />
                        <path className="orn-line" d="M 0 62 C 40 22 80 102 120 62 S 200 22 250 72" />
                        <path className="orn-faint" d="M 0 77 C 40 37 80 117 120 77 S 200 37 250 87" />
                    </g>

                    <g transform="translate(720 0)">
                        <circle className="orn-faint" cx="90" cy="110" r="78" />
                        <circle className="orn-dash" cx="90" cy="110" r="60" />
                        <circle className="orn-faint" cx="90" cy="110" r="44" />
                        <circle className="orn-line" cx="90" cy="110" r="26" />
                        <path className="orn-fill-strong" d="M 90 84 A 26 26 0 0 1 116 110 L 90 110 Z" />
                        <path className="orn-line" d="M 90 110 L 168 110" />
                        <path className="orn-dot" d="M 20 42 C 120 2 220 82 180 162" />
                        <path className="orn-line" d="M 160 42 L 210 32 L 195 77 L 245 87" />
                        <path className="orn-faint" d="M 160 57 L 200 49 L 187 85 L 230 94" />
                        <path className="orn-faint" d="M 150 142 A 50 50 0 0 1 200 92 A 35 35 0 0 1 165 57" />
                        <path className="orn-line" d="M 140 157 A 65 65 0 0 1 205 92 A 50 50 0 0 1 155 42" />
                    </g>

                    <g transform="translate(960 0)">
                        <ellipse className="orn-faint" cx="110" cy="100" rx="90" ry="40" transform="rotate(-18 110 100)" />
                        <ellipse className="orn-line" cx="110" cy="100" rx="68" ry="28" transform="rotate(24 110 100)" />
                        <circle className="orn-line" cx="110" cy="100" r="10" />
                        <circle className="orn-fill-strong" cx="110" cy="100" r="5" />
                        <path className="orn-line" d="M 30 172 C 60 112 110 72 170 52" />
                        <path className="orn-faint" d="M 42 172 C 70 120 112 86 166 66" />
                        {Array.from({ length: 8 }).map((_, i) => (
                            <path key={i} className="orn-faint" d={`M ${50 + i * 14} ${162 - i * 10} l ${-10 + (i % 3) * 6} -18`} />
                        ))}
                        <path className="orn-dot" d="M 10 72 C 80 22 200 32 210 102 C 220 162 130 192 50 162" />
                        <path className="orn-fill" d="M 190 32 L 230 62 L 205 97 Z" />
                        <path className="orn-line" d="M 190 32 L 230 62 L 205 97 Z" />
                    </g>

                    <g transform="translate(1200 0)">
                        {Array.from({ length: 10 }).map((_, i) => (
                            <line
                                key={i}
                                className="orn-faint"
                                x1={10 + i * 22}
                                y1={42 + (i % 4) * 12}
                                x2={10 + i * 22}
                                y2={172 - (i % 3) * 14}
                            />
                        ))}
                        <path className="orn-line" d="M 20 102 A 80 80 0 0 1 100 22" />
                        <path className="orn-faint" d="M 10 117 A 95 95 0 0 1 110 22" />
                        <path className="orn-line" d="M 220 62 A 70 70 0 0 1 150 132" />
                        <path className="orn-faint" d="M 235 57 A 85 85 0 0 1 145 147" />
                        <g transform="translate(120 122)">
                            <path className="orn-line" d="M -40 0 H 40 M 0 -40 V 40 M -28 -28 L 28 28 M 28 -28 L -28 28" />
                            <circle className="orn-faint" cx="0" cy="0" r="20" />
                            <circle className="orn-line" cx="0" cy="0" r="9" />
                        </g>
                        <path className="orn-dot" d="M 0 42 C 60 2 140 32 160 82" />
                    </g>
                </pattern>
            </defs>
            <rect width="100%" height="210" fill={`url(#${patternId})`} />
        </svg>
    )
}