import { classes } from './battle.js'

const ink = '#18243a'
const blue = '#1265ef'
const navy = '#092e85'
const white = '#f2fbff'
const skins = ['#ffb467', '#d98955', '#ffcd93', '#bd7148', '#efa56d', '#934c30', '#ffd4a2', '#b96b45']
const shadows = ['#dc8248', '#ae5437', '#dc935a', '#925037', '#c77243', '#6e3228', '#eca46c', '#8e4733']
const brows = ['#733125', '#3e234d', '#1d3e60', '#382a31', '#594037', '#332531', '#764129', '#472638']
const poses = [-.10, .09, -.04, -.11, .05, -.13, .08, -.04]

// Every caller receives a fresh transparent canvas for its own DOM parent.
export function portrait(type) {
  const icon = document.createElement('canvas')
  icon.width = 120
  icon.height = 100
  const ctx = icon.getContext('2d')
  const { color, dark } = classes[type]
  const skin = skins[type], shadow = shadows[type], brow = brows[type]
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  function box(fill, x, y, w, h) {
    ctx.fillStyle = fill
    ctx.fillRect(x, y, w, h)
  }
  function poly(fill, points, outline = true) {
    ctx.beginPath()
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))
    ctx.closePath()
    ctx.fillStyle = fill
    ctx.fill()
    if (outline) {
      ctx.strokeStyle = ink
      ctx.lineWidth = 3.5
      ctx.stroke()
    }
  }
  function line(color, points, width) {
    ctx.beginPath()
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke()
  }
  function outlinedLine(color, points, width) {
    line(ink, points, width + 5)
    line(color, points, width)
  }

  // The head and shoulders share the same blue-and-white team silhouette as the 3D squad.
  ctx.save()
  ctx.translate(43, 52)
  ctx.rotate(poses[type])
  poly(navy, [[-34, 24], [-25, 16], [25, 16], [40, 30], [36, 44], [-35, 44]])
  poly(blue, [[-19, 20], [20, 20], [23, 44], [-21, 44]])
  poly(white, [[-34, 23], [-23, 18], [-17, 26], [-21, 39], [-38, 35]])
  poly(white, [[22, 19], [33, 22], [39, 34], [23, 37]])
  box('#4aa9ff', -14, 24, 16, 5)
  box('#f3d366', -6, 39, 12, 4)

  poly(navy, [[-31, -30], [25, -31], [33, -22], [33, 17], [23, 27], [-31, 25]])
  poly(skin, [[-27, -16], [23, -16], [25, 17], [17, 23], [-27, 21]])
  poly(shadow, [[16, -16], [25, -16], [25, 17], [17, 23], [-27, 21], [-27, 16], [16, 16]], false)
  box('#ffe3b2', -23, -12, 11, 3)
  const eyes = type === 1 || type === 5 || type === 7 ? 8 : 10
  box(ink, -19, -4, 8, eyes)
  box(ink, 7, -4, 8, eyes)
  box(white, -18, -3, 3, 3)
  box(white, 8, -3, 3, 3)
  const furrow = type === 1 || type === 3 || type === 5 ? 4 : -1
  line(brow, [[-22, -9], [-9, -9 + furrow]], 4)
  line(brow, [[4, -9 + furrow], [17, -9]], 4)
  if (type === 0 || type === 7) {
    line('#68353a', [[-7, 11], [1, 13], [11, 9]], 3)
  } else {
    line('#68353a', [[-8, 12], [6, 10]], 3)
  }

  poly(blue, [[-34, -22], [-28, -35], [22, -35], [33, -26], [35, -16], [-35, -16]])
  poly('#4aa9ff', [[-28, -32], [18, -32], [24, -27], [-30, -27]], false)
  poly(white, [[-35, -20], [35, -20], [33, -13], [-34, -13]])

  // The oversized crest is readable before the tiny face details.
  switch (type) {
    case 0: // Shooter: single gold stripe
      poly(color, [[-12, -38], [1, -39], [6, -20], [-9, -18]])
      line('#fff0a1', [[-9, -35], [-5, -24]], 3)
      break
    case 1: // Bruiser: twin horns
      poly(color, [[-27, -29], [-36, -36], [-37, -47], [-25, -39], [-18, -31]])
      poly(color, [[16, -31], [27, -40], [34, -45], [31, -32], [23, -26]])
      break
    case 2: // Ice: diamond crystal
      poly(color, [[-17, -34], [-4, -48], [10, -34], [-4, -21]])
      poly('#d9ffff', [[-4, -45], [1, -34], [-4, -27], [-12, -34]], false)
      break
    case 3: // Sniper: monocular scope visor
      poly(dark, [[-31, -13], [30, -13], [30, -6], [-31, -6]])
      poly(dark, [[0, -13], [25, -13], [28, 8], [2, 8]])
      poly(color, [[5, -9], [21, -9], [24, 2], [6, 3]], false)
      line(white, [[13, -7], [13, 1]], 2)
      line(white, [[9, -3], [18, -3]], 2)
      break
    case 4: // Poison: hood framing the face
      poly(dark, [[-35, -19], [-34, -35], [-13, -44], [19, -35], [32, -15], [25, 23], [17, 20], [21, -10], [10, -25], [-16, -25], [-26, -13], [-25, 23], [-35, 13]])
      line(color, [[-31, -27], [-14, -38], [17, -30]], 5)
      break
    case 5: // Lightning: zigzag crest
      poly(color, [[-15, -45], [8, -45], [-1, -34], [11, -34], [-15, -12], [-9, -27], [-23, -27]])
      line('#fff6b8', [[-12, -40], [0, -40]], 3)
      break
    case 6: // Trapper: pair of goggles
      poly(dark, [[-32, -12], [30, -12], [30, 8], [-32, 8]])
      poly(color, [[-27, -11], [-8, -11], [-5, 6], [-28, 7]])
      poly(color, [[4, -11], [23, -11], [26, 6], [3, 6]])
      line(white, [[-24, -7], [-16, -7]], 3)
      line(white, [[7, -7], [15, -7]], 3)
      break
    case 7: // Commander: crown and sweeping plume
      poly(color, [[-24, -19], [-29, -36], [-15, -29], [-5, -38], [7, -29], [20, -35], [25, -19]])
      poly(color, [[-9, -37], [-10, -48], [8, -44], [24, -40], [11, -34]])
      line(white, [[-15, -23], [15, -23]], 3)
      break
  }
  ctx.restore()

  // Offset weapons have generous silhouettes so their class still reads at 40 CSS pixels.
  switch (type) {
    case 0: // Bundle of wooden throwing sticks
      outlinedLine('#b9763d', [[80, 87], [98, 21]], 9)
      outlinedLine('#d49b58', [[93, 90], [110, 30]], 7)
      line(color, [[84, 66], [100, 70]], 8)
      line('#ffef95', [[86, 63], [99, 67]], 3)
      break
    case 1: // Heavy block hammer
      outlinedLine('#a9653a', [[88, 85], [95, 38]], 10)
      poly(dark, [[75, 16], [104, 13], [115, 23], [113, 48], [81, 53], [72, 43]])
      poly(color, [[75, 16], [104, 13], [110, 21], [81, 27]], false)
      line('#e9ccff', [[79, 19], [100, 17]], 4)
      poly('#6f627f', [[105, 25], [114, 22], [112, 46], [103, 48]], false)
      break
    case 2: // Crystal staff
      outlinedLine('#a66a3c', [[85, 88], [93, 31]], 8)
      poly(color, [[77, 26], [91, 9], [107, 27], [94, 47]])
      poly('#d9ffff', [[91, 13], [99, 28], [94, 40], [85, 28]], false)
      break
    case 3: // Long rifle with scope
      ctx.save()
      ctx.translate(92, 48)
      ctx.rotate(.38)
      poly('#778da7', [[-13, -31], [10, -31], [10, 20], [4, 29], [4, 40], [-8, 40], [-8, 20], [-13, 13]])
      poly('#242b3d', [[-11, -40], [5, -40], [5, -10], [-11, -10]])
      box('#d7e5ef', -7, -37, 4, 24)
      poly(color, [[7, -15], [17, -15], [17, 3], [7, 3]])
      line(white, [[10, -11], [15, -11]], 2)
      ctx.restore()
      break
    case 4: // Flask of poison
      poly('#cfecf3', [[85, 33], [101, 33], [101, 45], [113, 58], [111, 77], [79, 81], [72, 68], [85, 46]])
      poly(color, [[78, 60], [90, 55], [108, 61], [106, 73], [81, 77], [76, 68]], false)
      poly(dark, [[85, 29], [103, 29], [103, 38], [85, 38]])
      line(white, [[87, 47], [81, 60]], 4)
      box('#e8ffbb', 94, 63, 5, 5)
      break
    case 5: // Lightning fork
      outlinedLine('#b58a54', [[85, 89], [94, 39]], 9)
      outlinedLine(color, [[82, 13], [80, 35], [92, 45], [107, 38], [112, 15]], 8)
      outlinedLine(color, [[95, 11], [94, 38]], 6)
      line('#fff5b0', [[83, 16], [83, 31]], 2)
      break
    case 6: // Spiked mine
      poly(dark, [[94, 35], [101, 46], [113, 46], [110, 57], [117, 67], [106, 73], [104, 85], [92, 79], [81, 85], [76, 73], [66, 66], [76, 56], [75, 45], [86, 46]])
      poly('#69778c', [[83, 50], [101, 50], [109, 63], [100, 75], [84, 75], [75, 64]])
      poly(color, [[88, 58], [98, 57], [102, 65], [94, 72], [85, 65]])
      box('#eef8ff', 90, 59, 5, 4)
      break
    case 7: // Commander pennant
      outlinedLine('#ae764a', [[87, 89], [97, 12]], 7)
      poly(color, [[98, 13], [115, 16], [108, 33], [114, 48], [94, 43]])
      poly(white, [[101, 24], [108, 28], [100, 34], [97, 29]], false)
      break
  }
  return icon
}
