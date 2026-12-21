import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmDialog, DemoBadge, EmptyState, StatusBadge } from '../components/ui'

describe('UI primitives', () => {
  it('labels demo data clearly', () => {
    render(<DemoBadge label="Fictional demo provider" />)
    expect(screen.getByText('Fictional demo provider')).toBeInTheDocument()
  })
  it('renders request status labels', () => {
    render(<StatusBadge status="NO_PROVIDER" />)
    expect(screen.getByText('No provider available')).toBeInTheDocument()
  })
  it('renders an empty state', () => {
    render(<EmptyState title="Nothing here">Try again later</EmptyState>)
    expect(screen.getByText('Nothing here')).toBeInTheDocument()
  })
  it('confirm dialog calls back', () => {
    const onConfirm = vi.fn()
    const onCancel = vi.fn()
    render(<ConfirmDialog open title="Cancel request?" message="Sure?" confirmLabel="Yes, cancel" onConfirm={onConfirm} onCancel={onCancel} />)
    fireEvent.click(screen.getByText('Yes, cancel'))
    expect(onConfirm).toHaveBeenCalledOnce()
  })
})
