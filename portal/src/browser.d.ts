// Safari only: true when the page was opened from the home screen.
interface Navigator {
  standalone?: boolean
}

// The SDK as one script, bundled by tools/vite.ts.
declare module 'virtual:sdk' {
  const code: string
  export default code
}
