import {
  Badge,
  Button,
  Group,
  Loader,
  Modal,
  Stack,
  Text,
  UnstyledButton,
} from '@mantine/core';
import { modals } from '@mantine/modals';
import { IconFileUpload } from '@tabler/icons-react';
import { useRef, useState, type DragEvent } from 'react';
import { MoneyText } from '../../components/display/MoneyText';
import tableClasses from '../../components/display/DataTable.module.css';
import { useImportNfe } from '../../hooks/use-bills';
import { ApiError } from '../../lib/http';
import { BillFormModal } from './BillFormModal';
import {
  fileError,
  pendingReviews,
  repeatedInQueue,
  type QueueItem,
} from './nfe-import';
import classes from './NfeImportModal.module.css';

const STATUS_LABELS: Record<QueueItem['status'], string> = {
  reading: 'Lendo',
  ready: 'Pronta',
  failed: 'Recusada',
  imported: 'Importada',
};

const STATUS_COLORS: Record<QueueItem['status'], string> = {
  reading: 'gray',
  ready: 'blue',
  failed: 'red',
  imported: 'green',
};

let sequence = 0;
const nextId = () => {
  sequence += 1;
  return `nfe-${sequence}`;
};

export function NfeImportModal({ onClose }: { onClose: () => void }) {
  const importNfe = useImportNfe();
  const inputRef = useRef<HTMLInputElement>(null);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const update = (id: string, changes: Partial<QueueItem>) =>
    setQueue((items) =>
      items.map((item) => (item.id === id ? { ...item, ...changes } : item)),
    );

  const read = async (file: File, id: string) => {
    try {
      const proposal = await importNfe.mutateAsync(file);
      setQueue((items) => {
        const current = items.find((item) => item.id === id);
        if (!current) {
          return items;
        }
        const ready = { ...current, status: 'ready' as const, proposal };
        const repeated = repeatedInQueue(items, ready);
        return items.map((item) =>
          item.id === id
            ? repeated
              ? {
                  ...current,
                  status: 'failed' as const,
                  error: 'Esta nota já está na fila',
                }
              : ready
            : item,
        );
      });
    } catch (error) {
      update(id, {
        status: 'failed',
        error:
          error instanceof ApiError
            ? error.messages.join(' ')
            : 'Não foi possível ler o arquivo',
      });
    }
  };

  const addFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) {
      return;
    }
    const added = Array.from(files).map((file) => {
      const error = fileError(file);
      return {
        file,
        item: {
          id: nextId(),
          fileName: file.name,
          status: error ? ('failed' as const) : ('reading' as const),
          ...(error ? { error } : {}),
        },
      };
    });
    setQueue((items) => [...items, ...added.map(({ item }) => item)]);
    for (const { file, item } of added) {
      if (item.status === 'reading') {
        await read(file, item.id);
      }
    }
  };

  const handleDrop = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    setDragging(false);
    void addFiles(event.dataTransfer.files);
  };

  const remove = (id: string) =>
    setQueue((items) => items.filter((item) => item.id !== id));

  const readyItems = queue.filter((item) => item.status === 'ready');
  const reviewing = queue.find((item) => item.id === reviewingId);

  const nextReadyAfter = (id: string) => {
    const ready = queue.filter(
      (item) => item.status === 'ready' && item.id !== id,
    );
    const index = queue.findIndex((item) => item.id === id);
    return (
      ready.find((item) => queue.indexOf(item) > index) ?? ready[0] ?? null
    );
  };

  const requestClose = () => {
    const pending = pendingReviews(queue);
    if (pending === 0) {
      onClose();
      return;
    }
    modals.openConfirmModal({
      title: 'Sair da importação',
      centered: true,
      children: (
        <Text size="sm">
          {pending === 1
            ? 'Uma nota ainda não foi conferida e não será salva.'
            : `${pending} notas ainda não foram conferidas e não serão salvas.`}
        </Text>
      ),
      labels: { confirm: 'Sair sem salvar', cancel: 'Continuar conferindo' },
      confirmProps: { color: 'red' },
      onConfirm: onClose,
    });
  };

  if (reviewing?.proposal) {
    const id = reviewing.id;
    const position = `${readyItems.findIndex((item) => item.id === id) + 1} de ${readyItems.length}`;
    const goNext = () => setReviewingId(nextReadyAfter(id)?.id ?? null);
    return (
      <BillFormModal
        key={id}
        bill={null}
        review={{
          proposal: reviewing.proposal,
          position,
          onSkip: goNext,
          onDiscard: () => {
            goNext();
            remove(id);
          },
          onImported: () => {
            goNext();
            update(id, { status: 'imported' });
          },
        }}
        onClose={() => setReviewingId(null)}
      />
    );
  }

  return (
    <Modal opened onClose={requestClose} title="Importar NF-e" size="lg">
      <Stack gap="md">
        <UnstyledButton
          className={classes.dropzone}
          data-dragging={dragging || undefined}
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
        >
          <Stack gap={4} align="center">
            <IconFileUpload size={28} stroke={1.5} />
            <Text size="sm" fw={700}>
              Arraste os XMLs das notas ou clique para escolher
            </Text>
            <Text size="xs" c="dimmed">
              Arquivo .xml da NF-e, até 2 MB cada. Nada é salvo antes da
              conferência.
            </Text>
          </Stack>
        </UnstyledButton>
        <input
          ref={inputRef}
          type="file"
          accept=".xml,text/xml,application/xml"
          multiple
          hidden
          onChange={(event) => {
            void addFiles(event.currentTarget.files);
            event.currentTarget.value = '';
          }}
        />

        {queue.length > 0 && (
          <div className={tableClasses.wrapper}>
            <table className={tableClasses.table}>
              <thead>
                <tr>
                  <th>Arquivo</th>
                  <th className={tableClasses.numeric}>Valor</th>
                  <th>Situação</th>
                  <th className={tableClasses.actions} />
                </tr>
              </thead>
              <tbody>
                {queue.map((item) => (
                  <tr key={item.id}>
                    <td>
                      {item.proposal
                        ? `NF-e ${item.proposal.number} · ${item.proposal.supplier.name}`
                        : item.fileName}
                      <span className={tableClasses.secondary}>
                        {item.error ??
                          (item.proposal
                            ? `${item.proposal.installments.length} boleto(s) · ${item.proposal.warnings.length} aviso(s)`
                            : item.fileName)}
                      </span>
                    </td>
                    <td className={tableClasses.numeric}>
                      {item.proposal ? (
                        <MoneyText value={item.proposal.totalAmount} />
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className={classes.status}>
                      {item.status === 'reading' ? (
                        <Loader size="xs" />
                      ) : (
                        <Badge
                          variant="light"
                          color={STATUS_COLORS[item.status]}
                        >
                          {STATUS_LABELS[item.status]}
                        </Badge>
                      )}
                    </td>
                    <td className={tableClasses.actions}>
                      <Group gap={4} wrap="nowrap" justify="flex-end">
                        {item.status === 'ready' && (
                          <Button
                            size="xs"
                            onClick={() => setReviewingId(item.id)}
                          >
                            Conferir
                          </Button>
                        )}
                        {item.status !== 'reading' &&
                          item.status !== 'imported' && (
                            <Button
                              size="xs"
                              variant="subtle"
                              color="gray"
                              onClick={() => remove(item.id)}
                            >
                              Remover
                            </Button>
                          )}
                      </Group>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Group justify="flex-end">
          <Button variant="default" onClick={requestClose}>
            Fechar
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
