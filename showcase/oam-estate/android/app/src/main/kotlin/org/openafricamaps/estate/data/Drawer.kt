package org.openafricamaps.estate.data

import java.io.File
import java.io.IOException
import kotlinx.serialization.KSerializer
import kotlinx.serialization.SerializationException

/** Un fichier du téléphone, lu une fois. Un fichier abîmé ou d'une ancienne version se lit comme vide. */
class Drawer<T>(private val file: File, private val serializer: KSerializer<T>, private val empty: T) {
    private var kept: T? = null

    @Synchronized
    fun read(): T = kept ?: try {
        json.decodeFromString(serializer, file.readText())
    } catch (_: IOException) {
        empty
    } catch (_: SerializationException) {
        empty
    }.also { kept = it }

    /** Écrit à côté puis remplace : une coupure ne laisse pas un demi-fichier. */
    @Synchronized
    fun write(value: T) {
        kept = value
        try {
            file.parentFile?.mkdirs()
            val next = File(file.path + ".new")
            next.writeText(json.encodeToString(serializer, value))
            if (!next.renameTo(file)) {
                file.delete()
                next.renameTo(file)
            }
        } catch (_: IOException) {
            // Plus de place : la valeur reste en mémoire jusqu'à la fermeture.
        }
    }

    fun clear() = write(empty)
}
