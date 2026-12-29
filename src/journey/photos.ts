const large = import.meta.glob<string>('../photos/*.webp', { eager: true, import: 'default', query: '?url' })
const small = import.meta.glob<string>('../photos/small/*.webp', { eager: true, import: 'default', query: '?url' })

export const photoUrl = (file: string, light: boolean) => (light ? small[`../photos/small/${file}`] : large[`../photos/${file}`])
