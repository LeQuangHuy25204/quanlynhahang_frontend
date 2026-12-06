/**
 * Nhóm các dòng món trên hóa đơn / tạm tính theo từng người tham gia (Participant / OrderedByName)
 * để hiển thị rõ từng bạn trong nhóm đã gọi món gì và tạm tính riêng của từng người.
 * Hỗ trợ cả dữ liệu PascalCase (Invoice) và camelCase (Checkout Preview).
 *
 * @param {Array} lines - Danh sách dòng món trên hóa đơn / tạm tính
 * @returns {Array<{ key: string, participantName: string, lines: Array, subtotal: number }>}
 */
export function groupInvoiceLinesByParticipant(lines = []) {
  const groupsMap = new Map();

  for (const line of lines) {
    const rawName = (line.OrderedByName ?? line.orderedByName ?? '').trim();
    const participantName = rawName || 'Khách tại bàn';
    const pid = line.ParticipantID ?? line.participantId;
    const key = pid ? `p_${pid}` : `n_${participantName.toLowerCase()}`;

    if (!groupsMap.has(key)) {
      groupsMap.set(key, {
        key,
        participantName,
        lines: [],
        subtotal: 0,
      });
    }

    const group = groupsMap.get(key);
    const rawAmount = line.Amount ?? line.amount;
    const qty = Number(line.Quantity ?? line.quantity ?? 0);
    const price = Number(line.UnitPrice ?? line.unitPrice ?? 0);
    const lineAmount = rawAmount != null ? Number(rawAmount) : qty * price;

    group.lines.push(line);
    group.subtotal += lineAmount;
  }

  return Array.from(groupsMap.values());
}
