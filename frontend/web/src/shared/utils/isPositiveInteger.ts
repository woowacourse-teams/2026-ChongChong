export default function isPositiveInteger(value: number) {
  return Number.isInteger(value) && value > 0;
}
