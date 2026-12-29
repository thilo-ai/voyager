import { type BufferGeometry, Mesh, type MeshStandardMaterial } from 'three'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import decoderCode from 'three/addons/libs/draco/gltf/draco_wasm_wrapper.js?url'
import decoder from 'three/addons/libs/draco/gltf/draco_decoder.wasm?url'
import file from './voyager-probe.glb?url'

export interface Piece {
  geometry: BufferGeometry
  material: MeshStandardMaterial
}

/**
 * NASA's model of the Voyagers, in metres. The antenna looks along +y, the long boom runs along +z and the
 * middle of the body is at zero.
 */
export async function loadVoyager(): Promise<Piece[]> {
  const draco = new DRACOLoader().setDecoderPath({ js: decoderCode, wasm: decoder })
  try {
    const { scene } = await new GLTFLoader().setDRACOLoader(draco).loadAsync(file)
    scene.updateMatrixWorld(true)
    const pieces: Piece[] = []
    scene.traverse((object) => {
      if (!(object instanceof Mesh)) return
      const material = object.material as MeshStandardMaterial
      // A bare cube inside the body, left over from the modelling.
      if (!material.map) return
      pieces.push({ geometry: object.geometry.applyMatrix4(object.matrixWorld), material })
    })
    return pieces
  } finally {
    draco.dispose()
  }
}
