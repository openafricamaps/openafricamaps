class AppFormatter {
  AppFormatter._();

  /// 80 m, 350 m, 1,2 km, 24 km.
  static String distance(double meters) {
    if (meters < 100) return '${(meters / 10).round() * 10} m';
    if (meters < 975) return '${(meters / 50).round() * 50} m';
    final km = meters / 1000;
    return '${(km < 10 ? km.toStringAsFixed(1) : km.round().toString()).replaceFirst('.0', '').replaceFirst('.', ',')} km';
  }

  /// 1 min, 45 min, 2 h 05.
  static String duration(double seconds) {
    final minutes = (seconds / 60).round();
    if (minutes < 60) return '${minutes < 1 ? 1 : minutes} min';
    return '${minutes ~/ 60} h ${(minutes % 60).toString().padLeft(2, '0')}';
  }

  /// 14:05.
  static String time(DateTime time) {
    final local = time.toLocal();
    return '${local.hour.toString().padLeft(2, '0')}:${local.minute.toString().padLeft(2, '0')}';
  }
}
