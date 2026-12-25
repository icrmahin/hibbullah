/* eslint-disable react-hooks/set-state-in-effect -- data fetching and derived state sync require setState inside effects */
import { useState, useEffect, useCallback, useRef } from 'react'
import { useAuth } from './useAuth'
import type { Order } from '../types/order'
import { fetchOrders, fetchOrderById, createOrder } from '../services/orders'
import { normalizeError } from '../utils/errorHandling'

const ORDERS_PAGE_SIZE = 30;

export function useOrders() {
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const loadingMoreRef = useRef(false)
  const requestIdRef = useRef(0)

  const loadOrders = useCallback(async () => {
    const requestId = ++requestIdRef.current
    setLoading(true)
    setLoadingMore(false)
    setError(null)
    loadingMoreRef.current = false
    try {
      const data = await fetchOrders({ limit: ORDERS_PAGE_SIZE, offset: 0 })
      if (requestId !== requestIdRef.current) return
      setOrders(data)
      setHasMore(data.length === ORDERS_PAGE_SIZE)
    } catch (err) {
      if (requestId === requestIdRef.current) {
        setError(normalizeError(err).message)
      }
    } finally {
      if (requestId === requestIdRef.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadOrders()
  }, [loadOrders])

  const loadMore = useCallback(async () => {
    if (!hasMore || loadingMoreRef.current) return
    const requestId = requestIdRef.current
    loadingMoreRef.current = true
    setLoadingMore(true)
    try {
      const nextPage = await fetchOrders({
        limit: ORDERS_PAGE_SIZE,
        offset: orders.length,
      })
      if (requestId !== requestIdRef.current) return
      setOrders((current) => [...current, ...nextPage])
      setHasMore(nextPage.length === ORDERS_PAGE_SIZE)
    } catch (err) {
      if (requestId === requestIdRef.current) {
        setError(normalizeError(err).message)
      }
    } finally {
      if (requestId === requestIdRef.current) {
        loadingMoreRef.current = false
        setLoadingMore(false)
      }
    }
  }, [hasMore, orders.length])

  const reload = useCallback(() => loadOrders(), [loadOrders])

  return { orders, loading, loadingMore, hasMore, error, reload, loadMore }
}

export function useOrder(orderId?: string) {
  const [order, setOrder] = useState<Order | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!orderId) {
      setOrder(null)
      return
    }

    setLoading(true)
    setError(null)

    let cancelled = false

    import('../services/orders').then(({ fetchOrderById }) => {
      fetchOrderById(orderId)
        .then(order => {
          if (!cancelled) setOrder(order)
        })
        .catch(err => {
          if (!cancelled) setError(normalizeError(err).message)
        })
        .finally(() => {
          if (!cancelled) setLoading(false)
        })
    })

    return () => { cancelled = true }
  }, [orderId])

  const reload = useCallback(() => {
    if (orderId) {
      setLoading(true)
      setError(null)
      import('../services/orders').then(({ fetchOrderById }) => {
        fetchOrderById(orderId)
          .then(order => setOrder(order))
          .catch(err => setError(normalizeError(err).message))
          .finally(() => setLoading(false))
      })
    }
  }, [orderId])

  return { order, loading, error, reload }
}

export function useCreateOrder() {
  const { user } = useAuth()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const create = useCallback(async (addressId: string, note?: string): Promise<string> => {
    if (!user) throw new Error('User not authenticated')
    setLoading(true)
    setError(null)
    try {
      const orderId = await createOrder(user.id, addressId, note)
      return orderId
    } catch (err) {
      const message = normalizeError(err).message
      setError(message)
      throw new Error(message)
    } finally {
      setLoading(false)
    }
  }, [user])

  return { create, loading, error }
}
