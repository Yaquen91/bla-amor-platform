export const deliveryLabels: Record<string, string> = {
  ready_handover: 'Lista para entregar',
  hold: 'Retira luego',
  delivered: 'Entregada',
  preparing: 'Pendiente de preparación',
  ready_pickup: 'Listo para retirar',
  ready_dispatch: 'Listo para despachar',
  picked_up: 'Retirado',
  dispatched: 'Despachado',
};

export const depotTransitions: Record<string, string[]> = {
  preparing: ['ready_pickup', 'ready_dispatch'],
  ready_pickup: ['picked_up'],
  ready_dispatch: ['dispatched'],
};

export function deliveryEvent(action: string) {
  const [kind, before, after] = action.split(':');
  return kind === 'delivery' && before && after
    ? deliveryLabels[before] + ' → ' + deliveryLabels[after]
    : undefined;
}
