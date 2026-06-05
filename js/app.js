const clePanier = 'mini-food-truck-cart'
const cleCommandes = 'mini-food-truck-orders'
const cleIdCommande = 'mini-food-truck-next-id'


const tempsPreparation = 4000
const tempsLivraison = 4000
const tauxTva = 0.1
const maxCommande = 5

const menuContainer = document.getElementById('menu')
const cartItemsContainer = document.getElementById('cart-items')
const cartTotalElement = document.getElementById('cart-total')
const btnOrder = document.getElementById('btn-order')
const ordersContainer = document.getElementById('orders')
const orderSummaryContainer = document.getElementById('order-summary')
const btnConfirmOrder = document.getElementById('btn-confirm-order')
const notificationElement = document.getElementById('notification')
const notificationBody = notificationElement.querySelector('.toast-body')

const orderModal = new bootstrap.Modal(document.getElementById('orderModal'))
const notificationToast = new bootstrap.Toast(notificationElement, { delay: 3000 })

let menu = []
let panier = loadFromStorage(clePanier, [])
let commandes = loadFromStorage(cleCommandes, [])
let prochainId = Number(localStorage.getItem(cleIdCommande)) || 124395340
let resumeCommande = null
let timersCommandes = []

function loadFromStorage(key, defaultValue) {
    try {
        const rawValue = localStorage.getItem(key)
        if (!rawValue) {
            return defaultValue
        }

        return JSON.parse(rawValue)
    } catch (error) {
        return defaultValue
    }
}

function sauvegarderPanier() {
    localStorage.setItem(clePanier, JSON.stringify(panier))
}

function sauvegarderCommandes() {
    localStorage.setItem(cleCommandes, JSON.stringify(commandes))
}

function formatPrix(prix) {
    return `${prix}€`
}

function trouverPlat(id) {
    return menu.find((item) => item.id === Number(id))
}

function quantitePanier(id) {
    const item = panier.find((entry) => entry.id === id)
    return item ? item.quantity : 0
}

function lignesPanier() {
    return panier
        .map(function(entry) {
            const menuItem = trouverPlat(entry.id)
            if (!menuItem) {
                return null
            }
            return {
                id: menuItem.id,
                name: menuItem.name,
                description: menuItem.description,
                price: menuItem.price,
                image: menuItem.image,
                quantity: entry.quantity,
                total: menuItem.price * entry.quantity
            }
        })
        .filter(function(item) {
            return item !== null
        })
}


function totalPanier() {
    return lignesPanier().reduce((total, item) => total + item.total, 0)
}

function nombreCommandesActives() {
    return commandes.filter((commande) => commande.status !== 'Annulée' && commande.status !== 'Livré !').length
}

function afficherNotification(message, type = 'info') {
    notificationBody.textContent = message
    notificationElement.classList.remove('bg-success', 'bg-danger', 'bg-warning', 'text-white')

    if (type === 'success') {
        notificationElement.classList.add('bg-success', 'text-white')
    }

    if (type === 'danger') {
        notificationElement.classList.add('bg-danger', 'text-white')
    }

    if (type === 'warning') {
        notificationElement.classList.add('bg-warning')
    }

    notificationToast.show()
}

function construireCarteMenu(item) {
    const col = document.createElement('div')
    col.className = 'col-md-6'

    col.innerHTML = `
        <div class="card h-100 shadow-sm">
            <img src="${item.image}" class="card-img-top" alt="${item.name}">
            <div class="card-body d-flex flex-column">
                <h3 class="h5">${item.name}</h3>
                <p class="text-muted flex-grow-1">${item.description}</p>
                <div class="d-flex justify-content-between align-items-center">
                    <strong>${formatPrix(item.price)}</strong>
                    <button class="btn btn-outline-primary btn-sm btn-add">
                        Ajouter
                    </button>
                </div>
            </div>
        </div>
    `

    col.querySelector('.btn-add').addEventListener('click', () => {
        ajouterAuPanier(item.id)
    })

    return col
}

function afficherMenu() {
    menuContainer.innerHTML = ''
    menu.forEach((item) => {
        menuContainer.appendChild(construireCarteMenu(item))
    })
}

function afficherPanier() {
    const lignes = lignesPanier()
    cartItemsContainer.innerHTML = ''

    if (lignes.length === 0) {
        cartItemsContainer.innerHTML = '<p class="text-muted mb-0">Votre panier est vide.</p>'
        cartTotalElement.textContent = formatPrix(0)
        btnOrder.disabled = true
        return
    }

    lignes.forEach((item) => {
        const wrapper = document.createElement('div')
        wrapper.className = 'd-flex justify-content-between align-items-center mb-2 border-bottom pb-2'
        wrapper.innerHTML = `
            <div>
                <strong>${item.name}</strong><br>
                <small class="text-muted">${formatPrix(item.price)} l'unité</small>
            </div>
            <div class="d-flex align-items-center gap-2">
                <button class="btn btn-outline-secondary btn-sm btn-decrease">-</button>
                <span>${item.quantity}</span>
                <button class="btn btn-outline-secondary btn-sm btn-increase">+</button>
                <button class="btn btn-outline-danger btn-sm btn-remove">x</button>
            </div>
        `

        wrapper.querySelector('.btn-increase').addEventListener('click', () => {
            modifierQuantitePanier(item.id, 1)
        })

        wrapper.querySelector('.btn-decrease').addEventListener('click', () => {
            modifierQuantitePanier(item.id, -1)
        })

        wrapper.querySelector('.btn-remove').addEventListener('click', () => {
            retirerDuPanier(item.id)
        })

        cartItemsContainer.appendChild(wrapper)
    })

    cartTotalElement.textContent = formatPrix(totalPanier())
    btnOrder.disabled = false
}

function afficherCommandes() {
    ordersContainer.innerHTML = ''

    if (commandes.length === 0) {
        ordersContainer.innerHTML = '<p class="text-muted">Aucune commande pour le moment.</p>'
        return
    }

    commandes.forEach((commande) => {
        const card = document.createElement('div')
        card.className = 'col-md-6'

        const itemsText = commande.items
            .map((item) => `${item.name} x${item.quantity}`)
            .join(', ')

        const canCancel = commande.status === 'Préparation'

        card.innerHTML = `
            <div class="card shadow-sm h-100">
                <div class="card-body">
                    <div class="d-flex justify-content-between align-items-start">
                        <div>
                            <h3 class="h6 mb-1">Commande #${commande.id}</h3>
                            <p class="mb-1 text-muted">${itemsText}</p>
                        </div>
                        <span class="badge text-bg-${badgeCommande(commande.status)}">${commande.status}</span>
                    </div>
                    <hr>
                    <p class="mb-1"><strong>Total :</strong> ${formatPrix(commande.totalTtc)}</p>
                    <p class="mb-1"><small>HT : ${formatPrix(commande.totalHt)} | TVA : ${formatPrix(commande.tva)}</small></p>
                    <p class="mb-0"><small>Créée le ${new Date(commande.createdAt).toLocaleTimeString()}</small></p>
                </div>
                <div class="card-footer d-flex gap-2 justify-content-between">
                    <small class="text-muted align-self-center">${commande.progressLabel}</small>
                    <button class="btn btn-outline-danger btn-sm btn-cancel-order" ${canCancel ? '' : 'disabled'}>
                        Annuler
                    </button>
                </div>
            </div>
        `

        if (canCancel) {
            card.querySelector('.btn-cancel-order').addEventListener('click', () => {
                annulerCommande(commande.id)
            })
        }

        ordersContainer.appendChild(card)
    })
}

function badgeCommande(status) {
    if (status === 'Livré !') {
        return 'success'
    }

    if (status === 'En livraison') {
        return 'primary'
    }

    if (status === 'Annulée') {
        return 'secondary'
    }

    return 'warning'
}

function ajouterAuPanier(id) {
    const itemExistant = panier.find((entry) => entry.id === id)

    if (itemExistant) {
        itemExistant.quantity += 1
    } else {
        panier.push({ id, quantity: 1 })
    }

    sauvegarderPanier()
    afficherPanier()
}

function modifierQuantitePanier(id, change) {
    const item = panier.find((entry) => entry.id === id)
    if (!item) {
        return
    }

    item.quantity += change

    if (item.quantity <= 0) {
        panier = panier.filter((entry) => entry.id !== id)
    }

    sauvegarderPanier()
    afficherPanier()
}

function retirerDuPanier(id) {
    panier = panier.filter((entry) => entry.id !== id)
    sauvegarderPanier()
    afficherPanier()
}

function construireResumeCommande() {
    const items = lignesPanier()
    const totalHt = items.reduce((total, item) => total + item.total, 0)
    const tva = totalHt * tauxTva
    const totalTtc = totalHt + tva

    return {
        items,
        totalHt,
        tva,
        totalTtc
    }
}

function afficherResumeCommande(resume) {
    const itemsHtml = resume.items
        .map((item) => `
            <li class="list-group-item d-flex justify-content-between align-items-center">
                <span>${item.name} x${item.quantity}</span>
                <strong>${formatPrix(item.total)}</strong>
            </li>
        `)
        .join('')

    orderSummaryContainer.innerHTML = `
        <div class="mb-3">
            <ul class="list-group mb-3">
                ${itemsHtml}
            </ul>
            <p class="mb-1"><strong>Prix HT :</strong> ${formatPrix(resume.totalHt)}</p>
            <p class="mb-1"><strong>TVA :</strong> ${formatPrix(resume.tva)}</p>
            <p class="mb-0"><strong>Total TTC :</strong> ${formatPrix(resume.totalTtc)}</p>
        </div>
    `
}

async function fakePostCommande() {
    await delai(1200)
    return { ok: true }
}

function delai(duration) {
    return new Promise((resolve) => {
        setTimeout(resolve, duration)
    })
}

async function validerCommande() {
    if (panier.length === 0) {
        afficherNotification('Le panier est vide.', 'warning')
        return
    }

    if (nombreCommandesActives() >= maxCommande) {
        afficherNotification('Il y a déjà 5 commandes en cours.', 'danger')
        return
    }

    btnConfirmOrder.disabled = true

    try {
        const resume = construireResumeCommande()
        resumeCommande = resume
        await fakePostCommande()

        const commande = {
            id: prochainId++,
            items: resume.items,
            totalHt: resume.totalHt,
            tva: resume.tva,
            totalTtc: resume.totalTtc,
            status: 'Préparation',
            progressLabel: 'Préparation en cours',
            createdAt: Date.now(),
            statusStartedAt: Date.now()
        }

        commandes.unshift(commande)
        sauvegarderCommandes()
        localStorage.setItem(cleIdCommande, String(prochainId))
        afficherCommandes()
        orderModal.hide()
        panier = []
        sauvegarderPanier()
        afficherPanier()
        afficherNotification('Commande validée avec succès.', 'success')
        demarrerSuiviCommande(commande.id)
    } catch (error) {
        afficherNotification('Une erreur est survenue pendant la commande.', 'danger')
    } finally {
        btnConfirmOrder.disabled = false
        resumeCommande = null
    }
}

function demarrerSuiviCommande(commandeId) {
    const commande = commandes.find((entry) => entry.id === commandeId)
    if (!commande || commande.status === 'Annulée') {
        return
    }

    clearTimerExistant(commandeId)
    programmerEtapeSuivante(commandeId)
}

function programmerEtapeSuivante(commandeId) {
    const commande = commandes.find((entry) => entry.id === commandeId)
    if (!commande || commande.status === 'Annulée' || commande.status === 'Livré !') {
        return
    }

    const tempsEcoule = Date.now() - commande.statusStartedAt
    const dureeEtape = commande.status === 'Préparation' ? tempsPreparation : tempsLivraison
    const tempsRestant = Math.max(dureeEtape - tempsEcoule, 0)

    const idMinuteur = setTimeout(() => {
        avancerCommande(commandeId)
    }, tempsRestant)

    definirTimerCommande(commandeId, idMinuteur)
}

function avancerCommande(commandeId) {
    const commande = commandes.find((entry) => entry.id === commandeId)
    if (!commande || commande.status === 'Annulée') {
        return
    }

    if (commande.status === 'Préparation') {
        commande.status = 'En livraison'
        commande.progressLabel = 'Le livreur est en route'
        commande.statusStartedAt = Date.now()
        sauvegarderCommandes()
        afficherCommandes()
        programmerEtapeSuivante(commandeId)
        return
    }

    if (commande.status === 'En livraison') {
        commande.status = 'Livré !'
        commande.progressLabel = 'Commande livrée'
        commande.statusStartedAt = Date.now()
        sauvegarderCommandes()
        afficherCommandes()
        clearTimerExistant(commandeId)
    }
}

function clearTimerExistant(commandeId) {
    const timerEntry = timersCommandes.find((entry) => entry.id === commandeId)
    if (timerEntry) {
        clearTimeout(timerEntry.timerId)
        timersCommandes = timersCommandes.filter((entry) => entry.id !== commandeId)
    }
}

function definirTimerCommande(commandeId, timerId) {
    clearTimerExistant(commandeId)
    timersCommandes.push({ id: commandeId, timerId: timerId })
}

function annulerCommande(commandeId) {
    const commande = commandes.find((entry) => entry.id === commandeId)
    if (!commande || commande.status !== 'Préparation') {
        afficherNotification('Seule une commande en préparation peut être annulée.', 'warning')
        return
    }

    commande.status = 'Annulée'
    commande.progressLabel = 'Commande annulée'
    sauvegarderCommandes()
    clearTimerExistant(commandeId)
    afficherCommandes()
    afficherNotification('Commande annulée.', 'warning')
}

function restaurerMinuteurs() {
    commandes.forEach((commande) => {
        if (commande.status === 'Préparation' || commande.status === 'En livraison') {
            programmerEtapeSuivante(commande.id)
        }
    })
}

function restaurerVueCommandes() {
    commandes.forEach((commande) => {
        if (!commande.progressLabel) {
            if (commande.status === 'Préparation') {
                commande.progressLabel = 'Préparation en cours'
            }

            if (commande.status === 'En livraison') {
                commande.progressLabel = 'Le livreur est en route'
            }

            if (commande.status === 'Livré !') {
                commande.progressLabel = 'Commande livrée'
            }

            if (commande.status === 'Annulée') {
                commande.progressLabel = 'Commande annulée'
            }
        }
    })
    sauvegarderCommandes()
}

async function chargerMenu() {
    const response = await fetch('./menu.json', { cache: 'no-store' })
    if (!response.ok) {
        throw new Error('Menu introuvable')
    }

    menu = await response.json()
    afficherMenu()
}

function attacherEvenements() {
    btnOrder.addEventListener('click', () => {
        resumeCommande = construireResumeCommande()
        afficherResumeCommande(resumeCommande)
        orderModal.show()
    })

    btnConfirmOrder.addEventListener('click', function() {
        validerCommande()
    })
}

async function initialiser() {
    restaurerVueCommandes()
    afficherPanier()
    afficherCommandes()
    attacherEvenements()
    restaurerMinuteurs()

    try {
        await chargerMenu()
    } catch (error) {
        menuContainer.innerHTML = '<div class="alert alert-danger">Le menu n\'a pas pu être chargé.</div>'
    }
}

initialiser()
