import { ActionIcon, Menu, Tooltip } from '@mantine/core';
import {
  IconArrowBackUp,
  IconCashBanknote,
  IconDotsVertical,
  IconPencil,
  IconTrash,
} from '@tabler/icons-react';
import type { Receivable } from '../../api/types';
import { receivableDeleteBlockedReason } from './receivable-form';

interface ReceivableRowActionsProps {
  receivable: Receivable;
  onReceive: () => void;
  onReverse: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function ReceivableRowActions({
  receivable,
  onReceive,
  onReverse,
  onEdit,
  onDelete,
}: ReceivableRowActionsProps) {
  const received = receivable.status === 'PAID';
  const deleteBlocked = receivableDeleteBlockedReason(receivable);

  return (
    <Menu position="bottom-end" withinPortal shadow="md">
      <Menu.Target>
        <ActionIcon variant="subtle" color="gray" aria-label="Ações da NF">
          <IconDotsVertical size={16} />
        </ActionIcon>
      </Menu.Target>

      <Menu.Dropdown>
        {received ? (
          <Menu.Item
            leftSection={<IconArrowBackUp size={15} />}
            onClick={onReverse}
          >
            Estornar recebimento
          </Menu.Item>
        ) : (
          <Menu.Item
            leftSection={<IconCashBanknote size={15} />}
            onClick={onReceive}
          >
            Registrar recebimento
          </Menu.Item>
        )}

        <Menu.Divider />

        <Tooltip
          label="NF já recebida não pode ser editada; estorne antes"
          disabled={!received}
          withArrow
        >
          <div>
            <Menu.Item
              leftSection={<IconPencil size={15} />}
              disabled={received}
              onClick={onEdit}
            >
              Editar
            </Menu.Item>
          </div>
        </Tooltip>

        <Tooltip
          label={deleteBlocked}
          disabled={!deleteBlocked}
          withArrow
          multiline
          w={240}
        >
          <div>
            <Menu.Item
              color="red"
              leftSection={<IconTrash size={15} />}
              disabled={Boolean(deleteBlocked)}
              onClick={onDelete}
            >
              Excluir
            </Menu.Item>
          </div>
        </Tooltip>
      </Menu.Dropdown>
    </Menu>
  );
}
