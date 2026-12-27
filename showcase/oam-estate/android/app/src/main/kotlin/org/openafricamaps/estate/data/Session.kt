package org.openafricamaps.estate.data

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import java.io.File
import kotlinx.serialization.Serializable

/** La personne connectée. Les écrans lisent [me] : null, c'est une visite sans compte. */
class Session(folder: File, private val vault: Vault) {
    @Serializable
    private class Kept(val token: String = "", val me: Me? = null)

    private val drawer = Drawer(File(folder, "session.json"), Kept.serializer(), Kept())

    @Volatile
    var token: String? = drawer.read().token.takeIf { it.isNotEmpty() }?.let(vault::open)
        private set

    var me: Me? by mutableStateOf(drawer.read().me?.takeIf { token != null })
        private set

    fun enter(signed: SignedIn) {
        token = signed.token
        me = signed.me
        drawer.write(Kept(vault.close(signed.token), signed.me))
    }

    fun update(person: Me) {
        val current = token ?: return
        me = person
        drawer.write(Kept(vault.close(current), person))
    }

    fun leave() {
        token = null
        me = null
        drawer.clear()
    }
}
