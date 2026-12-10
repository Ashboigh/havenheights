'use client';

import { useState } from 'react';

import {
  Button,
  Checkbox,
  DataTable,
  EmptyState,
  Field,
  Heading,
  Input,
  LoadingState,
  Modal,
  MutedText,
  Select,
  Skeleton,
  Text,
  Textarea,
  ToastViewport,
  useToasts,
} from '@stayhub/ui';

const rows = [
  { id: 'u1', name: 'Kumasi Suite', status: 'Ready', rate: 'GHS 1,200.00' },
  { id: 'u2', name: 'Accra Loft', status: 'Occupied', rate: 'GHS 950.00' },
];

export default function CataloguePage() {
  const [modalOpen, setModalOpen] = useState(false);
  const { toasts, pushToast } = useToasts();

  return (
    <main className="shell sh-ui" style={{ maxWidth: 1100 }}>
      <p className="eyebrow">P0-40</p>
      <Heading level={1}>Design system catalogue</Heading>
      <MutedText style={{ marginTop: 8, marginBottom: 24 }}>
        Light-theme tokens and base components for Stayhub staff and guest apps.
      </MutedText>

      <section className="card" style={{ marginBottom: 16 }}>
        <Heading level={2}>Typography</Heading>
        <div style={{ marginTop: 12, display: 'grid', gap: 8 }}>
          <Heading level={1}>Heading 1</Heading>
          <Heading level={2}>Heading 2</Heading>
          <Heading level={3}>Heading 3</Heading>
          <Text>Body text for general content.</Text>
          <MutedText>Muted text for secondary information.</MutedText>
        </div>
      </section>

      <section className="card" style={{ marginBottom: 16 }}>
        <Heading level={2}>Buttons</Heading>
        <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="danger">Danger</Button>
          <Button variant="ghost">Ghost</Button>
          <Button size="sm">Small</Button>
          <Button disabled>Disabled</Button>
        </div>
      </section>

      <section className="card" style={{ marginBottom: 16 }}>
        <Heading level={2}>Forms</Heading>
        <div style={{ marginTop: 12, display: 'grid', gap: 4, maxWidth: 520 }}>
          <Field label="Guest name" htmlFor="guest-name" help="As shown on ID.">
            <Input id="guest-name" placeholder="Ama Mensah" />
          </Field>
          <Field label="Unit type" htmlFor="unit-type">
            <Select id="unit-type" defaultValue="suite">
              <option value="suite">Suite</option>
              <option value="studio">Studio</option>
            </Select>
          </Field>
          <Field label="Notes" htmlFor="notes" error="Notes are required for maintenance blocks.">
            <Textarea id="notes" hasError defaultValue="" />
          </Field>
          <Checkbox label="Send confirmation email" defaultChecked />
        </div>
      </section>

      <section className="card" style={{ marginBottom: 16 }}>
        <Heading level={2}>Table</Heading>
        <div style={{ marginTop: 12 }}>
          <DataTable
            columns={[
              { key: 'name', header: 'Unit', render: (r) => r.name },
              { key: 'status', header: 'Status', render: (r) => r.status },
              { key: 'rate', header: 'Rate', render: (r) => r.rate },
            ]}
            rows={rows}
            rowKey={(r) => r.id}
          />
        </div>
      </section>

      <section className="card" style={{ marginBottom: 16 }}>
        <Heading level={2}>Modal and toasts</Heading>
        <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button onClick={() => setModalOpen(true)}>Open modal</Button>
          <Button
            variant="secondary"
            onClick={() =>
              pushToast({ tone: 'success', title: 'Saved', message: 'Booking updated.' })
            }
          >
            Push toast
          </Button>
        </div>
        <Modal
          open={modalOpen}
          title="Confirm action"
          onClose={() => setModalOpen(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button onClick={() => setModalOpen(false)}>Confirm</Button>
            </>
          }
        >
          <Text>Modals are used for confirmations and focused tasks.</Text>
        </Modal>
        <ToastViewport toasts={toasts} />
      </section>

      <section className="card" style={{ marginBottom: 16 }}>
        <Heading level={2}>Empty and loading states</Heading>
        <div style={{ marginTop: 12, display: 'grid', gap: 16 }}>
          <EmptyState
            title="No bookings yet"
            body="New reservations will appear here once guests book."
            action={<Button size="sm">Create booking</Button>}
          />
          <LoadingState label="Loading bookings…" />
          <div style={{ display: 'grid', gap: 8 }}>
            <Skeleton style={{ height: 16, width: '60%' }} />
            <Skeleton style={{ height: 16, width: '90%' }} />
            <Skeleton style={{ height: 16, width: '75%' }} />
          </div>
        </div>
      </section>
    </main>
  );
}
