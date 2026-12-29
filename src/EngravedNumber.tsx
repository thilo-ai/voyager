/** The number in binary, drawn like on the record's cover: | is 1 and – is 0. */
export function EngravedNumber({ value }: { value: number }) {
  const bits = Math.floor(value).toString(2)
  return (
    <svg className="engraved" viewBox={`0 0 ${bits.length * 10} 12`} aria-hidden="true">
      <path
        d={[...bits].map((bit, i) => (bit === '1' ? `M${i * 10 + 5} 1v10` : `M${i * 10 + 1.5} 6h7`)).join('')}
      />
    </svg>
  )
}
