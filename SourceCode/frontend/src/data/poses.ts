interface Pose {
  kind: string
  label: string
  arrow: string
  arms?: string
  quiet: boolean
}

// Only label reviewed, built-in movements. Shoulder stretch includes tapping.
export const poses: Record<string, Pose | undefined> = {
  ex_cervical_relax: {
    kind: 'neck', quiet: true, label: '双肩放松 · 头向一侧轻倾',
    arrow: 'M154 32Q145 4 105 10L95 14M99 5L95 14L105 17',
  },
  ex_eye_20_20_20: {
    kind: 'eye', quiet: true, label: '移开视线 · 远眺约 6 米',
    arrow: 'M157 24H186M180 18L186 24L180 30',
  },
  ex_shoulder_stretch: {
    kind: 'shoulder', quiet: false, label: '双手交叉 · 向上伸展',
    arms: 'M109 57L98 27L122 7H138L162 27L151 57',
    arrow: 'M79 50V16L72 23M79 16L86 23M181 50V16L174 23M181 16L188 23',
  },
  ex_wrist_flex: {
    kind: 'wrist', quiet: true, label: '手臂前伸 · 轻拉手指向下',
    arms: 'M110 59L144 65L181 65L185 78M151 59L163 82L184 73',
    arrow: 'M185 48Q207 55 204 80L197 72M204 80L212 73',
  },
  ex_ankle_pump: {
    kind: 'ankle', quiet: true, label: '脚跟着地 · 缓慢勾起脚尖',
    arrow: 'M183 94Q193 76 178 62L177 72M178 62L188 62',
  },
  ex_breathing_444: {
    kind: 'breath', quiet: true, label: '吸气 4 秒 · 屏息 4 秒 · 呼气 4 秒',
    arms: 'M109 58L101 78L126 70M151 58L159 78L134 70',
    arrow: 'M86 66H57L65 59M57 66L65 73M174 66H203L195 59M203 66L195 73',
  },
}
