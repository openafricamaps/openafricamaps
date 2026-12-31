package io.github.openafricamaps.android

import androidx.compose.ui.graphics.ImageBitmap

/**
 * What a marker shows: a ready-made icon inside its dot, such as [Shop], or your
 * own [Picture] in place of the dot.
 */
public sealed class OamIcon {
    internal data class Ready(val name: String) : OamIcon()

    /**
     * Keep [bitmap] from one composition to the next, as
     * `ImageBitmap.imageResource(R.drawable.logo)` does.
     */
    public data class Picture(
        val bitmap: ImageBitmap,
        /** Longest side, in dp. */
        val size: Float = 40f,
    ) : OamIcon()

    public companion object {
        public val Motorcycle: OamIcon = Ready("motorcycle")
        public val Bicycle: OamIcon = Ready("bicycle")
        public val Car: OamIcon = Ready("car")
        public val Bus: OamIcon = Ready("bus")
        public val Truck: OamIcon = Ready("truck")
        public val Shop: OamIcon = Ready("shop")
        public val Market: OamIcon = Ready("market")
        public val Restaurant: OamIcon = Ready("restaurant")
        public val Hotel: OamIcon = Ready("hotel")
        public val Home: OamIcon = Ready("home")
        public val Pharmacy: OamIcon = Ready("pharmacy")
        public val Hospital: OamIcon = Ready("hospital")
        public val School: OamIcon = Ready("school")
        public val Bank: OamIcon = Ready("bank")
        public val Fuel: OamIcon = Ready("fuel")
        public val Garage: OamIcon = Ready("garage")
        public val Package: OamIcon = Ready("package")
        public val Person: OamIcon = Ready("person")
        public val Flag: OamIcon = Ready("flag")
        public val Star: OamIcon = Ready("star")

        /** The ready-made icons. */
        public val entries: List<OamIcon> = listOf(
            Motorcycle,
            Bicycle,
            Car,
            Bus,
            Truck,
            Shop,
            Market,
            Restaurant,
            Hotel,
            Home,
            Pharmacy,
            Hospital,
            School,
            Bank,
            Fuel,
            Garage,
            Package,
            Person,
            Flag,
            Star,
        )
    }
}
