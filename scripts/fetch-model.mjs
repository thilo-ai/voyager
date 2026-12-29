// Downloads NASA's 3D model of the Voyagers and saves it as src/voyager-probe.glb.
// The shape and the pictures on it stay as they are. The file holds every picture twice, as WebP and as PNG;
// only the WebP copies are kept, which makes it nine times smaller.
import { writeFile } from 'node:fs/promises'

const SOURCE = 'https://assets.science.nasa.gov/content/dam/science/cds/3d/resources/model/voyager-probe-(b)/Voyager%20Probe%20(B).glb'
const JSON_CHUNK = 0x4e4f534a
const BINARY_CHUNK = 0x004e4942

const response = await fetch(SOURCE)
if (!response.ok) throw new Error(`${SOURCE} answered ${response.status}`)
const file = Buffer.from(await response.arrayBuffer())
const jsonLength = file.readUInt32LE(12)
const model = JSON.parse(file.subarray(20, 20 + jsonLength).toString())
const binary = file.subarray(28 + jsonLength)

const kept = model.images.filter(({ mimeType }) => mimeType === 'image/webp')
for (const texture of model.textures) {
  const webp = texture.extensions.EXT_texture_webp
  webp.source = kept.indexOf(model.images[webp.source])
  delete texture.source
}
const dropped = new Set(model.images.filter((image) => !kept.includes(image)).map(({ bufferView }) => bufferView))
model.images = kept
model.extensionsRequired.push('EXT_texture_webp')

const places = new Map()
const parts = []
let length = 0
const pad = (buffer, fill) => Buffer.concat([buffer, Buffer.alloc((4 - (buffer.length % 4)) % 4, fill)])
model.bufferViews = model.bufferViews.filter((view, i) => {
  if (dropped.has(i)) return false
  places.set(i, places.size)
  const part = pad(binary.subarray(view.byteOffset, view.byteOffset + view.byteLength), 0)
  view.byteOffset = length
  length += part.length
  parts.push(part)
  return true
})
model.buffers = [{ byteLength: length }]
for (const image of model.images) image.bufferView = places.get(image.bufferView)
for (const { primitives } of model.meshes) {
  for (const { extensions } of primitives) {
    const draco = extensions.KHR_draco_mesh_compression
    draco.bufferView = places.get(draco.bufferView)
  }
}

const chunk = (type, data) => {
  const head = Buffer.alloc(8)
  head.writeUInt32LE(data.length, 0)
  head.writeUInt32LE(type, 4)
  return Buffer.concat([head, data])
}
const body = Buffer.concat([chunk(JSON_CHUNK, pad(Buffer.from(JSON.stringify(model)), ' ')), chunk(BINARY_CHUNK, Buffer.concat(parts))])
const head = Buffer.alloc(12)
head.write('glTF', 0)
head.writeUInt32LE(2, 4)
head.writeUInt32LE(12 + body.length, 8)
await writeFile(new URL('../src/voyager-probe.glb', import.meta.url), Buffer.concat([head, body]))
console.log(`src/voyager-probe.glb: ${Math.round((12 + body.length) / 1024)} KB`)
