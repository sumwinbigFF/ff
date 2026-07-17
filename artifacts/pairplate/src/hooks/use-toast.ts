import { useState, useEffect } from "react"

const TOAST_LIMIT = 1
const TOAST_REMOVE_DELAY = 1000000

type ToasterToast = {
  id: string
  title?: string
  description?: string
  action?: React.ReactNode
  variant?: "default" | "destructive"
}

let count = 0
function genId() {
  count = (count + 1) % Number.MAX_VALUE
  return count.toString()
}

type ActionType = {
  type: "ADD_TOAST"
  toast: ToasterToast
} | {
  type: "UPDATE_TOAST"
  toast: Partial<ToasterToast> & { id: string }
} | {
  type: "DISMISS_TOAST"
  toastId?: string
} | {
  type: "REMOVE_TOAST"
  toastId?: string
}

interface State {
  toasts: ToasterToast[]
}

export function useToast() {
  const [toasts, setToasts] = useState<ToasterToast[]>([])

  function toast({ ...props }: Omit<ToasterToast, "id">) {
    const id = genId()
    const update = (props: ToasterToast) =>
      setToasts((prev) =>
        prev.map((t) => (t.id === id ? { ...t, ...props } : t))
      )
    const dismiss = () => setToasts((prev) => prev.filter((t) => t.id !== id))
    
    setToasts((prev) => [{ ...props, id }, ...prev])
    return { id, dismiss, update }
  }

  return { toasts, toast, dismiss: (toastId?: string) => setToasts((prev) => prev.filter((t) => t.id !== toastId)) }
}
