/// Les cartes téléchargées. Le web n'en a pas : il reçoit la version vide.
library;

export 'offline_service_none.dart' if (dart.library.ffi) 'offline_service_device.dart';
