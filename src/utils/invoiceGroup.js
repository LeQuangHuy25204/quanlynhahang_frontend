/**
 * Nhóm các dòng món trên hóa đơn theo từng người tham gia (Participant / OrderedByName)
 * để hiển thị rõ từng bạn trong nhóm đã gọi món gì và tạm tính riêng của từng người.
 *
 * @param {Array} lines - Danh sách dòng món trên hóa đơn
 * @returns {Array<{ key: string, participantName: string, lines: Array, subtotal: number }>}
 */
export function groupInvoiceLinesByParticipant(lines = []) {
  const groupsMap = new Map();

  for (const line of lines) {
    const rawName = (line.OrderedByName || '').trim();
    const participantName = rawName || 'Khách tại bàn';
    const key = line.ParticipantID
      ? `p_${line.ParticipantID}`
      : `n_${participantName.toLowerCase()}`;

    if (!groupsMap.has(key)) {
      groupsMap.set(key, {
        key,
        participantName,
        lines: [],
        subtotal: 0,
      });
    }

    const group = groupsMap.get(key);
    const lineAmount =
      line.Amount != null
        ? Number(line.Amount)
        : Number(line.Quantity) * Number(line.UnitPrice);

    group.lines.push(line);
    group.subtotal += lineAmount;
  }

  return Array.from(groupsMap.values());
}
