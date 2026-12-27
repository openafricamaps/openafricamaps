'use client';

import type { Order } from '@contract';
import { At, DeliveryMap, type MapSource } from '@/components/map/delivery-map';
import { CourierMark, DoorMark, ShopMark } from '@/components/map/marks';

export function Track({ order, source }: { order: Order; source: MapSource }) {
  return (
    <DeliveryMap source={source} center={order.pickup} zoom={13} line={order.route} fit={order.route} padding={56} label={`Trajet de la commande ${order.code}`} className="h-[340px] rounded-xl sm:h-[420px]">
      <At point={order.pickup} above>
        <ShopMark motif={order.shop?.motif ?? 'parcel'} name={order.pickup.label} />
      </At>
      <At point={order.dropoff} above>
        <DoorMark />
      </At>
      {order.courier && order.courierPosition && (
        <At point={order.courierPosition} above>
          <CourierMark vehicle={order.courier.vehicle} name={order.courier.name} />
        </At>
      )}
    </DeliveryMap>
  );
}
